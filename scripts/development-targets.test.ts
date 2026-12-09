import { describe, expect, it } from "vitest";

import {
  assertOwnedAuthActor,
  assertLocalBaseUrl,
  assertSyntheticActorEmail,
  developmentStorageStatePath,
  PRODUCTION_PROJECT_REF,
  requireScriptEnv,
  resolveScriptTarget,
  verifySessionState,
} from "./development-targets.mjs";

const DEV_REF = "abcdefghijklmnopqrst";
const OTHER_DEV_REF = "zyxwvutsrqponmlkjihg";
const SERVICE_SECRET = "service-role-secret-value";

const devEnv = {
  APP_ENV: "development",
  SUPABASE_PROJECT_REF: DEV_REF,
  NEXT_PUBLIC_SUPABASE_URL: `https://${DEV_REF}.supabase.co`,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_SECRET,
};
const prodEnv = {
  APP_ENV: "production",
  SUPABASE_PROJECT_REF: PRODUCTION_PROJECT_REF,
  NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_SECRET,
};
const prodFlags = [
  "--environment=production",
  `--project-ref=${PRODUCTION_PROJECT_REF}`,
  `--confirm-production=${PRODUCTION_PROJECT_REF}`,
];

describe("development-only tools (Playwright auth, login smoke, QA helpers)", () => {
  it("accepts the loaded development project", () => {
    expect(resolveScriptTarget({ policy: "development", env: devEnv, argv: [] })).toEqual({
      environment: "development",
      projectRef: DEV_REF,
      url: `https://${DEV_REF}.supabase.co`,
    });
  });

  it("refuses production even with every production confirmation", () => {
    expect(() => resolveScriptTarget({ policy: "development", env: prodEnv, argv: prodFlags })).toThrow(
      /never targets production/,
    );
    expect(() => resolveScriptTarget({ policy: "development", env: prodEnv, argv: [] })).toThrow();
  });

  it("refuses development settings that point at the production project", () => {
    const env = {
      ...devEnv,
      SUPABASE_PROJECT_REF: PRODUCTION_PROJECT_REF,
      NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
    };
    expect(() => resolveScriptTarget({ policy: "development", env, argv: [] })).toThrow();
  });

  it("refuses a URL for a different project than SUPABASE_PROJECT_REF", () => {
    const env = { ...devEnv, NEXT_PUBLIC_SUPABASE_URL: `https://${OTHER_DEV_REF}.supabase.co` };
    expect(() => resolveScriptTarget({ policy: "development", env, argv: [] })).toThrow();
  });

  it("refuses missing environment identity instead of guessing", () => {
    for (const env of [{ ...devEnv, APP_ENV: undefined }, { ...devEnv, SUPABASE_PROJECT_REF: undefined }]) {
      expect(() => resolveScriptTarget({ policy: "development", env, argv: [] })).toThrow();
    }
  });

  it("refuses a confirmation flag or a mismatched --project-ref on a development run", () => {
    expect(() =>
      resolveScriptTarget({ policy: "development", env: devEnv, argv: [`--confirm-production=${PRODUCTION_PROJECT_REF}`] }),
    ).toThrow();
    expect(() =>
      resolveScriptTarget({ policy: "development", env: devEnv, argv: [`--project-ref=${OTHER_DEV_REF}`] }),
    ).toThrow(/does not match/);
  });

  it("refuses running inside Vercel Production", () => {
    expect(() =>
      resolveScriptTarget({ policy: "development", env: { ...devEnv, VERCEL_ENV: "production" }, argv: [] }),
    ).toThrow();
  });
});

describe("production-only maintenance (staff seeding, email migration, carrier loader)", () => {
  it("accepts production only with all three exact confirmations", () => {
    expect(resolveScriptTarget({ policy: "production", env: prodEnv, argv: [...prodFlags, "--apply"] })).toEqual({
      environment: "production",
      projectRef: PRODUCTION_PROJECT_REF,
      url: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
    });
  });

  it.each(prodFlags.map((flag) => [flag]))("refuses when %s is missing", (missing) => {
    const argv = prodFlags.filter((flag) => flag !== missing);
    expect(() => resolveScriptTarget({ policy: "production", env: prodEnv, argv })).toThrow(
      /Production maintenance requires/,
    );
  });

  it("refuses a wrong confirmation value, a space-separated value or a repeated flag", () => {
    const wrong = prodFlags.map((flag) => flag.replace(/=lihekcuksskwipkajjyv$/, `=${OTHER_DEV_REF}`));
    expect(() => resolveScriptTarget({ policy: "production", env: prodEnv, argv: wrong })).toThrow();
    expect(() =>
      resolveScriptTarget({
        policy: "production",
        env: prodEnv,
        argv: [...prodFlags.slice(0, 2), "--confirm-production", PRODUCTION_PROJECT_REF],
      }),
    ).toThrow(/needs a value/);
    expect(() =>
      resolveScriptTarget({ policy: "production", env: prodEnv, argv: [...prodFlags, "--environment=development"] }),
    ).toThrow(/only once/);
  });

  it("refuses the development env file even with production confirmations", () => {
    expect(() => resolveScriptTarget({ policy: "production", env: devEnv, argv: prodFlags })).toThrow();
  });
});

describe("explicit-target maintenance (create-user, claim templates, client-data clearing)", () => {
  const devFlags = ["--environment=development", `--project-ref=${DEV_REF}`];

  it("requires an explicit target", () => {
    expect(() => resolveScriptTarget({ policy: "explicit", env: devEnv, argv: [] })).toThrow(/explicit target/);
    expect(() =>
      resolveScriptTarget({ policy: "explicit", env: devEnv, argv: ["--environment=development"] }),
    ).toThrow(/--project-ref/);
  });

  it("accepts a development target that names the loaded project", () => {
    expect(resolveScriptTarget({ policy: "explicit", env: devEnv, argv: [...devFlags, "--apply"] }).projectRef).toBe(
      DEV_REF,
    );
  });

  it("refuses a target that differs from the loaded env", () => {
    expect(() =>
      resolveScriptTarget({ policy: "explicit", env: devEnv, argv: ["--environment=development", `--project-ref=${OTHER_DEV_REF}`] }),
    ).toThrow(/does not match/);
    expect(() => resolveScriptTarget({ policy: "explicit", env: devEnv, argv: prodFlags })).toThrow(/does not match/);
  });

  it("requires the production confirmation for a production target", () => {
    expect(() => resolveScriptTarget({ policy: "explicit", env: prodEnv, argv: prodFlags.slice(0, 2) })).toThrow(
      /Production maintenance requires/,
    );
    expect(resolveScriptTarget({ policy: "explicit", env: prodEnv, argv: prodFlags }).projectRef).toBe(
      PRODUCTION_PROJECT_REF,
    );
  });

  it("refuses a production confirmation on a development target", () => {
    expect(() =>
      resolveScriptTarget({
        policy: "explicit",
        env: devEnv,
        argv: [...devFlags, `--confirm-production=${PRODUCTION_PROJECT_REF}`],
      }),
    ).toThrow(/only to --environment=production/);
  });

  it("keeps the existing destructive confirmation free of the target flag", () => {
    expect(
      resolveScriptTarget({ policy: "explicit", env: devEnv, argv: [...devFlags, "--apply", "--confirm=CLEAR-CLIENT-DATA"] })
        .projectRef,
    ).toBe(DEV_REF);
  });
});

describe("required env", () => {
  it("names missing variables without echoing any present value", () => {
    let message = "";
    try {
      requireScriptEnv(devEnv, ["SUPABASE_SERVICE_ROLE_KEY", "PLAYWRIGHT_TEST_PASSWORD"]);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("PLAYWRIGHT_TEST_PASSWORD");
    expect(message).not.toContain(SERVICE_SECRET);
    expect(() => requireScriptEnv({ TEST_EMAIL: "  " }, ["TEST_EMAIL"])).toThrow(/TEST_EMAIL/);
  });
});

describe("browser target and actor", () => {
  it("allows only the exact local app origin", () => {
    expect(assertLocalBaseUrl("http://localhost:3010")).toBe("http://localhost:3010");
    expect(assertLocalBaseUrl("http://localhost:3010/")).toBe("http://localhost:3010");
    for (const url of [
      "https://pacific-insurance-ph-ten.vercel.app",
      "https://localhost:3010",
      "http://127.0.0.1:3010",
      "http://localhost:3000",
      "http://localhost",
      "http://localhost:3010//",
      "http://localhost:3010/login",
      "http://localhost:3010?",
      "http://localhost:3010/#",
      "http://user:pass@localhost:3010",
      "http://localhost.example.com:3010",
      undefined,
    ]) {
      expect(() => assertLocalBaseUrl(url)).toThrow();
    }
  });

  it("stores sessions per development project and never for production", () => {
    expect(developmentStorageStatePath(DEV_REF, "/repo/app")).toBe(`/repo/app/.auth/development/${DEV_REF}/staff.json`);
    expect(() => developmentStorageStatePath(PRODUCTION_PROJECT_REF, "/repo/app")).toThrow();
    expect(() => developmentStorageStatePath("../escape", "/repo/app")).toThrow();
  });

  it("accepts only seeded fixture actors", () => {
    expect(assertSyntheticActorEmail(" QA-Owner@Example.Invalid ")).toBe("qa-owner@example.invalid");
    expect(() => assertSyntheticActorEmail("admin@pacificinsuranceph.com")).toThrow();
    expect(() => assertSyntheticActorEmail("someone-else@example.invalid")).toThrow();
    expect(() => assertSyntheticActorEmail("qa-owner@example.invalid.evil.com")).toThrow();
    expect(() => assertSyntheticActorEmail(undefined)).toThrow();
  });

  describe("owned Auth actor", () => {
    const email = "qa-owner@example.invalid";
    const publicRow = { id: "u1", email, role: "Owner", status: "Active" };
    const authUser = { id: "u1", email, app_metadata: { dev_fixture: "seed-development", fixture_key: "owner" } };

    it("accepts the Active, tagged fixture whose rows agree", () => {
      expect(assertOwnedAuthActor({ email, publicRow, authUser })).toBe("u1");
      expect(
        assertOwnedAuthActor({
          email: "qa-agent@example.invalid",
          publicRow: { id: "u4", email: "qa-agent@example.invalid", role: "Viewer", status: "Active" },
          authUser: { id: "u4", email: "qa-agent@example.invalid", app_metadata: { dev_fixture: "seed-development", fixture_key: "agent" } },
        }),
      ).toBe("u4");
    });

    it("refuses a missing or mismatched CRM row", () => {
      expect(() => assertOwnedAuthActor({ email, publicRow: null, authUser })).toThrow(/seed-development/);
      expect(() => assertOwnedAuthActor({ email, publicRow: { ...publicRow, email: "qa-admin@example.invalid" }, authUser })).toThrow();
    });

    it("refuses an Inactive actor instead of reactivating it", () => {
      expect(() => assertOwnedAuthActor({ email, publicRow: { ...publicRow, status: "Inactive" }, authUser })).toThrow(
        /never reactivates/,
      );
    });

    it("refuses a CRM role that differs from the fixture", () => {
      expect(() => assertOwnedAuthActor({ email, publicRow: { ...publicRow, role: "Viewer" }, authUser })).toThrow(/role/);
    });

    it("refuses an Auth account that is a different user or email", () => {
      expect(() => assertOwnedAuthActor({ email, publicRow, authUser: null })).toThrow(/does not match/);
      expect(() => assertOwnedAuthActor({ email, publicRow, authUser: { ...authUser, id: "u2" } })).toThrow(/does not match/);
      expect(() =>
        assertOwnedAuthActor({ email, publicRow, authUser: { ...authUser, email: "qa-admin@example.invalid" } }),
      ).toThrow(/does not match/);
    });

    it("refuses an untagged or differently tagged Auth account", () => {
      for (const app_metadata of [
        undefined,
        {},
        { dev_fixture: "manual", fixture_key: "owner" },
        { dev_fixture: "seed-development", fixture_key: "admin" },
        { provider: "email" },
      ]) {
        expect(() => assertOwnedAuthActor({ email, publicRow, authUser: { ...authUser, app_metadata } })).toThrow(
          /not a seed-development fixture/,
        );
      }
    });

    it("refuses a non-fixture email even when its rows are consistent", () => {
      const other = "admin@pacificinsuranceph.com";
      expect(() =>
        assertOwnedAuthActor({
          email: other,
          publicRow: { ...publicRow, email: other },
          authUser: { ...authUser, email: other },
        }),
      ).toThrow(/seeded development fixtures/);
    });
  });
});

describe("saved session verification", () => {
  const b64url = (value: string) => Buffer.from(value).toString("base64url");
  const jwt = (claims: Record<string, unknown>) =>
    `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify(claims))}.signature`;
  const session = (iss: string, sub = "user-1") => ({
    access_token: jwt({ iss, sub, aud: "authenticated" }),
    refresh_token: "refresh",
    user: { id: sub },
  });
  const devIssuer = `https://${DEV_REF}.supabase.co/auth/v1`;
  type StoredCookie = { name: string; value: string; domain: string };
  const cookie = (name: string, value: string, domain = "localhost"): StoredCookie => ({ name, value, domain });
  const stateWith = (...cookies: StoredCookie[]) => ({ cookies, origins: [] });
  const expected = { projectRef: DEV_REF, baseUrl: "http://localhost:3010" };

  it("accepts a chunked development session for the expected actor", () => {
    const encoded = `base64-${b64url(JSON.stringify(session(devIssuer)))}`;
    const state = stateWith(
      cookie(`sb-${DEV_REF}-auth-token.0`, encoded.slice(0, 40)),
      cookie(`sb-${DEV_REF}-auth-token.1`, encoded.slice(40)),
      cookie("NID", "third-party", "google.com"),
    );
    expect(verifySessionState(state, { ...expected, expectedUserId: "user-1" })).toEqual({ userId: "user-1" });
  });

  it("refuses a cookie named for development but issued by another project", () => {
    const prodIssued = `base64-${b64url(JSON.stringify(session(`https://${PRODUCTION_PROJECT_REF}.supabase.co/auth/v1`)))}`;
    expect(() => verifySessionState(stateWith(cookie(`sb-${DEV_REF}-auth-token`, prodIssued)), expected)).toThrow(
      /different Supabase project/,
    );
  });

  it("refuses another project's auth cookie even alongside a valid one", () => {
    const valid = `base64-${b64url(JSON.stringify(session(devIssuer)))}`;
    const state = stateWith(
      cookie(`sb-${DEV_REF}-auth-token`, valid),
      cookie(`sb-${PRODUCTION_PROJECT_REF}-auth-token`, valid),
    );
    expect(() => verifySessionState(state, expected)).toThrow(/outside the local development project/);
  });

  it("refuses a session saved from a non-local server or a hosted Supabase domain", () => {
    const valid = `base64-${b64url(JSON.stringify(session(devIssuer)))}`;
    expect(() =>
      verifySessionState(stateWith(cookie(`sb-${DEV_REF}-auth-token`, valid, "pacific-insurance-ph-ten.vercel.app")), expected),
    ).toThrow();
    expect(() =>
      verifySessionState(
        stateWith(cookie(`sb-${DEV_REF}-auth-token`, valid), cookie("other", "x", `${DEV_REF}.supabase.co`)),
        expected,
      ),
    ).toThrow(/hosted Supabase domain/);
    expect(() => verifySessionState(stateWith(cookie(`sb-${DEV_REF}-auth-token`, valid)), {
      ...expected,
      baseUrl: "https://pacific-insurance-ph-ten.vercel.app",
    })).toThrow();
  });

  it("refuses another project's state in local storage", () => {
    const valid = `base64-${b64url(JSON.stringify(session(devIssuer)))}`;
    const state = {
      cookies: [cookie(`sb-${DEV_REF}-auth-token`, valid)],
      origins: [{ origin: "http://localhost:3010", localStorage: [{ name: `sb-${PRODUCTION_PROJECT_REF}-auth-token` }] }],
    };
    expect(() => verifySessionState(state, expected)).toThrow();
  });

  it("refuses to validate any state against the production project", () => {
    const prodIssued = `base64-${b64url(JSON.stringify(session(`https://${PRODUCTION_PROJECT_REF}.supabase.co/auth/v1`)))}`;
    const state = stateWith(cookie(`sb-${PRODUCTION_PROJECT_REF}-auth-token`, prodIssued));
    expect(() => verifySessionState(state, { ...expected, projectRef: PRODUCTION_PROJECT_REF })).toThrow(
      /only for a development project/,
    );
  });

  it("refuses a different user, a missing cookie or an undecodable token without leaking it", () => {
    const valid = `base64-${b64url(JSON.stringify(session(devIssuer)))}`;
    expect(() =>
      verifySessionState(stateWith(cookie(`sb-${DEV_REF}-auth-token`, valid)), { ...expected, expectedUserId: "user-2" }),
    ).toThrow(/different user/);
    expect(() => verifySessionState(stateWith(), expected)).toThrow(/no auth cookie/);
    let message = "";
    try {
      verifySessionState(stateWith(cookie(`sb-${DEV_REF}-auth-token`, "base64-not-a-session-secret")), expected);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/could not be decoded/);
    expect(message).not.toContain("not-a-session-secret");
  });
});
