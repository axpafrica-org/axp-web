import { afterEach, describe, expect, it, vi } from "vitest";
import { poolConfig } from "../services/pg";

describe("poolConfig TLS", () => {
  it("encrypts a remote connection by default, verifying only with a CA", () => {
    expect(poolConfig("postgres://u:p@db.example.com:5432/x", "").ssl).toEqual({ rejectUnauthorized: false });
    expect(poolConfig("postgres://u:p@db.example.com:5432/x", "PEM").ssl).toEqual({
      ca: "PEM",
      rejectUnauthorized: true
    });
  });

  it("connects to a local host without TLS", () => {
    expect(poolConfig("postgres://u:p@localhost:5432/x", "").ssl).toBe(false);
  });

  it("turns TLS off for an explicit sslmode=disable, and strips it from the URL", () => {
    const config = poolConfig("postgres://u:p@axp-backoffice-postgres:5432/axp_leads?sslmode=disable", "PEM");
    expect(config.ssl).toBe(false);
    expect(config.connectionString).toBe("postgres://u:p@axp-backoffice-postgres:5432/axp_leads");
  });

  it("still encrypts for sslmode=require", () => {
    expect(poolConfig("postgres://u:p@db.example.com:5432/x?sslmode=require", "").ssl).toEqual({
      rejectUnauthorized: false
    });
  });
});

describe("DATABASE_CA_CERT", () => {
  const managed = "postgres://u:p@private-db.example.com:25060/axp_leads?sslmode=verify-full";

  async function configWith(vars: { DATABASE_CA_CERT?: string; SUPABASE_DB_CA_CERT?: string }, url = managed) {
    vi.resetModules();
    vi.stubEnv("DATABASE_CA_CERT", vars.DATABASE_CA_CERT ?? "");
    vi.stubEnv("SUPABASE_DB_CA_CERT", vars.SUPABASE_DB_CA_CERT ?? "");
    return (await import("../services/pg")).poolConfig(url);
  }

  afterEach(() => vi.unstubAllEnvs());

  it("verifies a managed database with the CA, and keeps node-postgres from overriding it", async () => {
    const config = await configWith({ DATABASE_CA_CERT: "LINE1\\nLINE2" });
    expect(config.ssl).toEqual({ ca: "LINE1\nLINE2", rejectUnauthorized: true });
    expect(config.connectionString).toBe("postgres://u:p@private-db.example.com:25060/axp_leads");
  });

  it("still accepts the old name SUPABASE_DB_CA_CERT", async () => {
    expect((await configWith({ SUPABASE_DB_CA_CERT: "OLD" })).ssl).toEqual({ ca: "OLD", rejectUnauthorized: true });
  });

  it("prefers DATABASE_CA_CERT when both names are set", async () => {
    const config = await configWith({ DATABASE_CA_CERT: "NEW", SUPABASE_DB_CA_CERT: "OLD" });
    expect(config.ssl).toEqual({ ca: "NEW", rejectUnauthorized: true });
  });

  it("keeps sslmode=disable working for the current server", async () => {
    const url = "postgres://u:p@axp-backoffice-postgres:5432/axp_leads?sslmode=disable";
    expect((await configWith({}, url)).ssl).toBe(false);
    expect((await configWith({ DATABASE_CA_CERT: "PEM" }, url)).ssl).toBe(false);
  });
});
