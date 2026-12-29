// Vitest global setup for the server test suite. The listings database and the
// database CA are left unset, so a developer's shell cannot change what the
// tests see.

process.env.LISTINGS_DB_URL = "";
process.env.DATABASE_CA_CERT = "";
process.env.SUPABASE_DB_CA_CERT = "";
