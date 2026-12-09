import type { NextConfig } from "next";
import { assertPublicSender, assertSupabaseTarget, resolveAppOrigin } from "./lib/runtime-environment.mjs";

assertSupabaseTarget({
  appEnv: process.env.APP_ENV,
  projectRef: process.env.SUPABASE_PROJECT_REF,
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  vercelEnv: process.env.VERCEL_ENV,
  operation: "app",
});
assertPublicSender({ appEnv: process.env.APP_ENV, senderEmail: process.env.NEXT_PUBLIC_GMAIL_SENDER_EMAIL });
resolveAppOrigin({
  appEnv: process.env.APP_ENV,
  appUrl: process.env.APP_URL,
  vercelEnv: process.env.VERCEL_ENV,
  vercelUrl: process.env.VERCEL_URL,
  productionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
});

const nextConfig: NextConfig = {
  // Automatic memoization for the 60-odd client components; the react-hooks v7
  // lint rules are the compiler's own preconditions and are kept at zero.
  reactCompiler: true,
  // SheetJS is CJS and guards optional `require("fs"/"stream")` calls that the
  // bundler can't statically resolve. Loading it externally on the server keeps
  // those from surfacing as critical-dependency warnings; it is only ever
  // imported from the dashboard export route, never from client code.
  serverExternalPackages: ["xlsx"],
  // OAuth callbacks contain short-lived authorization codes; never print their query in dev.
  logging: {
    incomingRequests: { ignore: [/^\/api\/integrations\/gmail\/callback(?:\?|$)/] },
  },
};

export default nextConfig;
