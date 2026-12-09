// Tests deliberately capture the legacy production sender before isomorphic modules load.
// Application runtime has no production fallback.
process.env.NEXT_PUBLIC_GMAIL_SENDER_EMAIL = "admin@pacificinsuranceph.com";
