// The leads insert with and without a listing, with a fake query function.
// The real SQL against Postgres is in homeready-db.integration.test.ts.

import { describe, expect, it, vi } from "vitest";
import { INSERT_LEAD_SQL, INSERT_LEAD_WITH_LISTING_SQL, insertHomeReadyLead, LeadsDbError, type HomeReadyLeadRow } from "../services/leads-db";

const lead = (listingSlug: string | null): HomeReadyLeadRow => ({
  legalName: "Adaeze Obi",
  preferredName: "Ada",
  email: "ada@example.com",
  phone: "+234 803 123 4567",
  applicationType: "Individual",
  leadSource: "Website",
  consentVersion: "PN-TEST-01",
  consentAt: new Date("2026-12-21T10:00:00Z"),
  verificationMethod: "OTP",
  verifiedAt: new Date("2026-12-21T10:01:00Z"),
  listingSlug
});

const pgError = (code: string) => Object.assign(new Error("Key (email)=(ada@example.com)"), { code });

describe("insertHomeReadyLead", () => {
  it("keeps the original insert when there is no listing", async () => {
    const db = { query: vi.fn(async () => ({ rows: [] })) };
    await insertHomeReadyLead(lead(null), db as never);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query.mock.calls[0][0]).toBe(INSERT_LEAD_SQL);
  });

  it("writes the listing as listingSlug", async () => {
    const db = { query: vi.fn(async () => ({ rows: [] })) };
    await insertHomeReadyLead(lead("palm-court-lekki"), db as never);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query.mock.calls[0][0]).toBe(INSERT_LEAD_WITH_LISTING_SQL);
    expect(db.query.mock.calls[0][1]).toHaveLength(11);
    expect((db.query.mock.calls[0][1] as unknown[])[10]).toBe("palm-court-lekki");
  });

  it("still saves the lead, without its listing, where the column does not exist yet", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const db = { query: vi.fn().mockRejectedValueOnce(pgError("42703")).mockResolvedValueOnce({ rows: [] }) };
    await insertHomeReadyLead(lead("palm-court-lekki"), db as never);
    expect(db.query.mock.calls.map((c) => c[0])).toEqual([INSERT_LEAD_WITH_LISTING_SQL, INSERT_LEAD_SQL]);
    error.mockRestore();
  });

  it("reports any other failure by its code, without retrying", async () => {
    const db = { query: vi.fn().mockRejectedValue(pgError("23514")) };
    const error = await insertHomeReadyLead(lead("palm-court-lekki"), db as never).catch((e) => e);
    expect(error).toBeInstanceOf(LeadsDbError);
    expect(error.code).toBe("23514");
    expect(db.query).toHaveBeenCalledTimes(1);
  });
});
