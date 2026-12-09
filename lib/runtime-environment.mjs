/** Production identity is fixed; development must use an independent project. */
export const PRODUCTION_PROJECT_REF = "lihekcuksskwipkajjyv";

const PRODUCTION_ORIGINS = new Set([
  "https://pacific-insurance-ph-ten.vercel.app",
  "https://pacific-insurance-ph-pacific-insurance-ph.vercel.app",
  "https://pacific-insurance-ph-git-master-pacific-insurance-ph.vercel.app",
  "https://pacific-insurance-1qe9cj1kg-pacific-insurance-ph.vercel.app",
]);

/** @param {unknown} value @returns {asserts value is 'development' | 'production'} */
function assertEnvironment(value) {
  if (value !== "development" && value !== "production") {
    throw new Error("APP_ENV must be development or production.");
  }
}

/**
 * Pure preflight shared by Next.js and maintenance tools. Never includes credentials in errors.
 * Production maintenance callers must additionally validate their explicit CLI confirmations.
 * @param {{ appEnv?: string, projectRef?: string, url?: string, vercelEnv?: string, operation: 'app' | 'development-script' | 'production-maintenance' }} input
 * @returns {string}
 */
export function assertSupabaseTarget({ appEnv, projectRef, url, vercelEnv, operation }) {
  assertEnvironment(appEnv);
  if (!projectRef || !/^[a-z0-9]{20}$/.test(projectRef)) {
    throw new Error("SUPABASE_PROJECT_REF must identify the intended Supabase project.");
  }
  if (!url || (url !== `https://${projectRef}.supabase.co` && url !== `https://${projectRef}.supabase.co/`)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be the HTTPS root of SUPABASE_PROJECT_REF.");
  }
  if (appEnv === "production" ? projectRef !== PRODUCTION_PROJECT_REF : projectRef === PRODUCTION_PROJECT_REF) {
    throw new Error("Supabase project does not match APP_ENV.");
  }
  if (vercelEnv !== undefined && !["development", "preview", "production"].includes(vercelEnv)) {
    throw new Error("VERCEL_ENV must identify a supported deployment environment.");
  }
  if (operation === "app") {
    if ((vercelEnv === "production") !== (appEnv === "production")) {
      throw new Error("Production app mode is permitted only in Vercel Production; local and Preview require development.");
    }
  } else if (operation === "development-script") {
    if (appEnv !== "development" || vercelEnv === "production") {
      throw new Error("Development tools cannot target production.");
    }
  } else if (operation === "production-maintenance") {
    if (appEnv !== "production" || (vercelEnv !== undefined && vercelEnv !== "production")) {
      throw new Error("Production maintenance requires an explicit production target.");
    }
  } else {
    throw new Error("Unknown Supabase operation.");
  }
  return projectRef;
}

/** @param {string} value @returns {URL} */
function parseOrigin(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error("APP_URL must be a valid origin."); }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/"
    || (value !== parsed.origin && value !== `${parsed.origin}/`)) {
    throw new Error("APP_URL must contain only an origin, without credentials, path, query or fragment.");
  }
  return parsed;
}

/**
 * Invitation links must never fall through from Preview to a production hostname.
 * @param {{appEnv?: string, appUrl?: string, vercelEnv?: string, vercelUrl?: string, productionUrl?: string}} input
 * @returns {string}
 */
export function resolveAppOrigin({ appEnv, appUrl, vercelEnv, vercelUrl, productionUrl }) {
  assertEnvironment(appEnv);
  const explicit = appUrl?.trim();
  const candidate = explicit || (appEnv === "development"
    ? (vercelEnv === "preview" ? (vercelUrl ? `https://${vercelUrl}` : "") : "http://localhost:3010")
    : (productionUrl ? `https://${productionUrl}` : ""));
  if (!candidate) throw new Error("APP_URL is required when no deployment origin is available.");
  const parsed = parseOrigin(candidate);
  if (appEnv === "development") {
    if (PRODUCTION_ORIGINS.has(parsed.origin)) throw new Error("Development APP_URL cannot use a production origin.");
    if (vercelEnv === "production") throw new Error("Development APP_URL cannot run in Vercel Production.");
    if (vercelEnv === "preview") {
      if (parsed.protocol !== "https:") throw new Error("Preview APP_URL requires HTTPS.");
    } else if (parsed.origin !== "http://localhost:3010") {
      throw new Error("Local development APP_URL must be http://localhost:3010.");
    }
  } else if (parsed.protocol !== "https:") {
    throw new Error("Production APP_URL requires HTTPS.");
  }
  return parsed.origin;
}

/** Build-time protection for the public, inlined sender identity. @param {{appEnv?: string, senderEmail?: string}} input */
export function assertPublicSender({ appEnv, senderEmail }) {
  assertEnvironment(appEnv);
  if (!senderEmail || senderEmail !== senderEmail.trim().toLowerCase()
    || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(senderEmail)) {
    throw new Error("NEXT_PUBLIC_GMAIL_SENDER_EMAIL must be a lowercase bare mailbox address.");
  }
  if ((senderEmail === "admin@pacificinsuranceph.com") !== (appEnv === "production")) {
    throw new Error("The public Gmail sender must match APP_ENV; development requires a separate controlled mailbox.");
  }
  return senderEmail;
}
