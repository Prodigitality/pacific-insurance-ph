/**
 * Centralized, validated access to environment variables.
 *
 * Values are read lazily so import-only consumers do not need credentials. Every
 * credential access validates the environment/project before creating a client.
 * Build/dev compilation validates the same contract in next.config.ts.
 */

import { assertSupabaseTarget, resolveAppOrigin } from "./runtime-environment.mjs";

function assertTarget(): void {
  assertSupabaseTarget({
    appEnv: process.env.APP_ENV,
    projectRef: process.env.SUPABASE_PROJECT_REF,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    vercelEnv: process.env.VERCEL_ENV,
    operation: "app",
  });
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Add it to .env.local (see .env.example).`,
    );
  }
  return value;
}

export const env = {
  /** Public — safe to expose to the browser. */
  get SUPABASE_URL(): string {
    assertTarget();
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  /** Public — safe to expose to the browser. */
  get SUPABASE_ANON_KEY(): string {
    assertTarget();
    return required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  },
  /** Server-only — bypasses Row-Level Security. Never expose to the browser. */
  get SUPABASE_SERVICE_ROLE_KEY(): string {
    assertTarget();
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  /**
   * Public origin for invitation links. Preview never uses the production fallback;
   * local development is fixed at port 3010.
   */
  get APP_URL(): string {
    return resolveAppOrigin({
      appEnv: process.env.APP_ENV,
      appUrl: process.env.APP_URL,
      vercelEnv: process.env.VERCEL_ENV,
      vercelUrl: process.env.VERCEL_URL,
      productionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    });
  },
} as const;
