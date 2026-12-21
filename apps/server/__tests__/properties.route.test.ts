// /api/properties with the listings database configured (mocked): listings
// come from it, and a failure answers the same 502 the page already handles.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { listListings, getListing } = vi.hoisted(() => ({
  listListings: vi.fn(),
  getListing: vi.fn()
}));

vi.mock("../services/listings-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/listings-db")>()),
  isListingsDbConfigured: () => true,
  listListings,
  getListing
}));

import { ListingsDbError } from "../services/listings-db";
import app from "../_core/create-app";

const get = async (path: string) => {
  const response = await app.fetch(new Request(`http://localhost/api${path}`));
  return { status: response.status, body: (await response.json()) as any };
};

describe("GET /api/properties from the listings database", () => {
  beforeEach(() => {
    listListings.mockReset();
    getListing.mockReset();
  });

  it("lists published listings", async () => {
    listListings.mockResolvedValue([{ slug: "palm-court-lekki", title: "Palm Court" }]);
    const res = await get("/properties");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, data: { properties: [{ slug: "palm-court-lekki", title: "Palm Court" }], source: "listings" } });
  });

  it("answers one listing, or null when it is not published", async () => {
    getListing.mockResolvedValueOnce({ slug: "palm-court-lekki" }).mockResolvedValueOnce(null);
    expect((await get("/properties/palm-court-lekki")).body.data).toEqual({ property: { slug: "palm-court-lekki" }, source: "listings" });
    expect((await get("/properties/old-estate")).body.data).toEqual({ property: null, source: "listings" });
  });

  it("answers 502 when the database cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    listListings.mockRejectedValue(new ListingsDbError("57P01"));
    const res = await get("/properties");
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("LISTINGS_UNAVAILABLE");
    expect(error).toHaveBeenCalledWith("[properties] could not read the listings database (57P01)");
    error.mockRestore();
  });
});
