import { afterEach, describe, expect, it, vi } from "vitest";
import { assertPublicSender, assertSupabaseTarget, PRODUCTION_PROJECT_REF, resolveAppOrigin } from "./runtime-environment.mjs";
import { env } from "./env";

const ref = "abcdefghijklmnopqrst";
const development = { appEnv: "development", projectRef: ref, url: `https://${ref}.supabase.co`, operation: "app" as const };
const production = { appEnv: "production", projectRef: PRODUCTION_PROJECT_REF, url: `https://${PRODUCTION_PROJECT_REF}.supabase.co`, vercelEnv: "production", operation: "app" as const };
afterEach(() => vi.unstubAllEnvs());

describe("Supabase target contract", () => {
  it("accepts local development, Preview development and Vercel Production", () => {
    expect(assertSupabaseTarget(development)).toBe(ref);
    expect(assertSupabaseTarget({ ...development, vercelEnv: "preview" })).toBe(ref);
    expect(assertSupabaseTarget(production)).toBe(PRODUCTION_PROJECT_REF);
  });
  it.each([
    { appEnv: undefined }, { appEnv: "test" }, { projectRef: undefined }, { projectRef: "wrong" },
    { url: undefined }, { url: "http://abcdefghijklmnopqrst.supabase.co" },
    { url: "https://abcdefghijklmnopqrst.supabase.co.attacker.test" },
    { url: "https://name:secret@abcdefghijklmnopqrst.supabase.co" },
    { url: "https://abcdefghijklmnopqrst.supabase.co/rest/v1" },
    { url: "https://abcdefghijklmnopqrst.supabase.co/?" },
    { url: "https://abcdefghijklmnopqrst.supabase.co/#" },
    { url: "https://abcdefghijklmnopqrst.supabase.co/?key=secret" },
    { vercelEnv: "production" }, { vercelEnv: "unknown" },
    { appEnv: "production" },
    { projectRef: PRODUCTION_PROJECT_REF, url: production.url },
  ])("rejects unsafe or missing target %j", (patch) => {
    expect(() => assertSupabaseTarget({ ...development, ...patch })).toThrow();
  });
  it("rejects production mode locally and on Preview", () => {
    expect(() => assertSupabaseTarget({ ...production, vercelEnv: undefined })).toThrow();
    expect(() => assertSupabaseTarget({ ...production, vercelEnv: "preview" })).toThrow();
  });
  it("never lets a development script reach production", () => {
    expect(() => assertSupabaseTarget({ ...production, operation: "development-script" })).toThrow();
    expect(assertSupabaseTarget({ ...development, operation: "development-script" })).toBe(ref);
    expect(assertSupabaseTarget({ ...production, vercelEnv: undefined, operation: "production-maintenance" })).toBe(PRODUCTION_PROJECT_REF);
    expect(() => assertSupabaseTarget({ ...development, operation: "production-maintenance" })).toThrow();
  });
  it("rejects credential access before creating an admin or session client", () => {
    vi.stubEnv("APP_ENV", "development");
    vi.stubEnv("SUPABASE_PROJECT_REF", PRODUCTION_PROJECT_REF);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", production.url);
    for (const key of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] as const) {
      expect(() => env[key]).toThrow("does not match");
    }
  });
  it("never reflects untrusted target values in errors", () => {
    expect(() => assertSupabaseTarget({ ...development, url: "https://secret:secret@example.test?secret" })).toThrow("HTTPS root");
    try { assertSupabaseTarget({ ...development, url: "secret" }); } catch (error) { expect(String(error)).not.toContain("secret"); }
  });
});

describe("invitation origins", () => {
  const preview = { appEnv: "development", vercelEnv: "preview", vercelUrl: "pacific-insurance-dev-pacific-insurance-ph.vercel.app", productionUrl: "pacific-insurance-ph-ten.vercel.app" };
  it("uses port 3010 locally and Preview's own hostname, never the production fallback", () => {
    expect(resolveAppOrigin({ appEnv: "development", productionUrl: preview.productionUrl })).toBe("http://localhost:3010");
    expect(resolveAppOrigin(preview)).toBe(`https://${preview.vercelUrl}`);
    expect(() => resolveAppOrigin({ ...preview, vercelUrl: undefined })).toThrow();
  });
  it("preserves validated explicit origins and production fallback", () => {
    expect(resolveAppOrigin({ ...preview, appUrl: "https://preview.example.test/" })).toBe("https://preview.example.test");
    expect(resolveAppOrigin({ appEnv: "production", appUrl: "https://app.example.test" })).toBe("https://app.example.test");
    expect(resolveAppOrigin({ appEnv: "production", productionUrl: preview.productionUrl })).toBe(`https://${preview.productionUrl}`);
  });
  it.each([
    "https://pacific-insurance-ph-ten.vercel.app", "https://pacific-insurance-ph-pacific-insurance-ph.vercel.app",
    "https://pacific-insurance-ph-git-master-pacific-insurance-ph.vercel.app",
    "https://pacific-insurance-1qe9cj1kg-pacific-insurance-ph.vercel.app",
    "https://user:password@preview.example.test", "https://preview.example.test/path",
    "https://preview.example.test/?", "https://preview.example.test/#", "https://preview.example.test/?q=1",
    "https://preview.example.test/#fragment", "http://preview.example.test",
  ])("rejects unsafe configured Preview origin %s", (appUrl) => {
    expect(() => resolveAppOrigin({ ...preview, appUrl })).toThrow();
  });
  it("rejects any local origin other than localhost:3010", () => {
    expect(() => resolveAppOrigin({ appEnv: "development", appUrl: "http://localhost:3000" })).toThrow();
    expect(() => resolveAppOrigin({ appEnv: "development", appUrl: "https://preview.example.test" })).toThrow();
  });
  it("makes the invitation consumer use the safe origin", () => {
    vi.stubEnv("APP_ENV", "development"); vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("APP_URL", ""); vi.stubEnv("VERCEL_URL", preview.vercelUrl);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", preview.productionUrl);
    expect(new URL("/auth/confirm", env.APP_URL).origin).toBe(`https://${preview.vercelUrl}`);
  });
});

describe("public sender build contract", () => {
  it("requires a distinct configured development mailbox", () => {
    expect(assertPublicSender({ appEnv: "development", senderEmail: "controlled@example.test" })).toBe("controlled@example.test");
    expect(assertPublicSender({ appEnv: "production", senderEmail: "admin@pacificinsuranceph.com" })).toBe("admin@pacificinsuranceph.com");
  });
  it.each([undefined, "", "admin@pacificinsuranceph.com", "Name <test@example.test>", "test@example.test,other@example.test", " TEST@example.test", "test@invalid"])('rejects unsafe development sender %s', (senderEmail) => {
    expect(() => assertPublicSender({ appEnv: "development", senderEmail })).toThrow();
  });
  it("rejects a development sender in production", () => {
    expect(() => assertPublicSender({ appEnv: "production", senderEmail: "test@example.test" })).toThrow();
  });
});
