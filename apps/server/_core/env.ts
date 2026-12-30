function readEnv(...values: Array<string | undefined>) {
  return values.find((value) => value !== undefined && value.trim() !== "");
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const cliPort = readCliPort(process.argv);

export const env = {
  NODE_ENV: nodeEnv,
  // Local standalone dev server only (_core/dev-server.ts). On Vercel the
  // function is invoked directly and never listens on a port.
  PORT: Number(cliPort ?? process.env.PORT ?? 9901),
  // HomeReady sign-up (routes/homeready.route.ts). All server-only; any one of
  // them empty switches registration off (503) rather than crashing the site.
  //
  // The leads database, as the INSERT-only `leads_website` role. See
  // services/leads-db.ts.
  LEADS_DB_URL: readEnv(process.env.LEADS_DB_URL) ?? "",
  // Website activity database, as an INSERT-only role. See
  // services/analytics-db.ts.
  ANALYTICS_DB_URL: readEnv(process.env.ANALYTICS_DB_URL) ?? "",
  // Website listings, published from the AXP CRM's Properties module: the
  // axp_listings database as the read-only `listings_website` role, which can
  // read the `published_properties` view and nothing else. See
  // services/listings-db.ts. Empty, /api/properties answers 502.
  LISTINGS_DB_URL: readEnv(process.env.LISTINGS_DB_URL) ?? "",
  // The website's own pending-sign-up / rate-limit tables (schema
  // `website_otp` in the same database, role `leads_website_otp`). Never public.leads.
  HOMEREADY_STORE_DB_URL: readEnv(process.env.HOMEREADY_STORE_DB_URL) ?? "",
  // Optional PEM of the database CA (e.g. DigitalOcean Managed PostgreSQL's).
  // When set, every connection verifies the server certificate; without it
  // they are encrypted only. The old name SUPABASE_DB_CA_CERT is still read
  // for one release; DATABASE_CA_CERT wins when both are set.
  DATABASE_CA_CERT: readEnv(process.env.DATABASE_CA_CERT, process.env.SUPABASE_DB_CA_CERT) ?? "",
  // Secret for hashing one-time codes and rate-limit keys (32+ random bytes).
  HOMEREADY_OTP_SECRET: readEnv(process.env.HOMEREADY_OTP_SECRET) ?? "",
  // Resend, for emailing the one-time code.
  RESEND_API_KEY: readEnv(process.env.RESEND_API_KEY) ?? "",
  RESEND_FROM: readEnv(process.env.RESEND_FROM) ?? "",
  RESEND_BASE_URL: readEnv(process.env.RESEND_BASE_URL) ?? "https://api.resend.com"
};

function readCliPort(argv: string[]) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if ((arg === "-p" || arg === "--port") && argv[index + 1]) {
      return argv[index + 1];
    }

    if (arg.startsWith("--port=")) {
      return arg.slice("--port=".length);
    }
  }

  return undefined;
}
