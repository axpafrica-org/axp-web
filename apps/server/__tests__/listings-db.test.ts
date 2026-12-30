// The website listings read from axp_listings.published_properties, with a
// fake query function. The view itself is the AXP CRM's (its listings
// migration 0001); this checks what the website asks of it and how it maps
// the rows to the shape /api/properties has always returned.

import { describe, expect, it, vi } from "vitest";
import { GET_LISTING_SQL, getListing, LIST_LISTINGS_SQL, ListingsDbError, listListings } from "../services/listings-db";

const row = {
  slug: "palm-court-lekki",
  title: "Palm Court",
  summary: "Terraces ten minutes from the expressway.",
  description: null,
  location: "Lekki Phase 1",
  city: "Lagos",
  state: "Lagos",
  price: 48000000,
  currency: "NGN",
  bedrooms: 3,
  bathrooms: 3,
  property_type: "Terrace",
  images: ["https://axp.example.com/palm-court/cover.jpg"],
  features: ["Swimming pool", "2 Parking Spaces"]
};

const fakeDb = (rows: unknown[]) => ({ query: vi.fn(async () => ({ rows })) });

describe("listings database", () => {
  it("reads only the fourteen website columns from the view, newest first", async () => {
    const db = fakeDb([row]);
    expect(await listListings(db as never)).toEqual([row]);
    expect(db.query).toHaveBeenCalledWith(LIST_LISTINGS_SQL);
    expect(LIST_LISTINGS_SQL).toContain("from public.published_properties");
    expect(LIST_LISTINGS_SQL).toContain("order by published_at desc");
    expect(LIST_LISTINGS_SQL).not.toContain("developer");
  });

  it("answers an empty list when nothing is published", async () => {
    expect(await listListings(fakeDb([]) as never)).toEqual([]);
  });

  it("maps missing or odd values safely", async () => {
    const db = fakeDb([{ ...row, price: "48000000", bedrooms: null, images: null, features: "x", currency: null }]);
    const [p] = await listListings(db as never);
    expect(p).toMatchObject({ price: 48000000, bedrooms: null, images: [], features: [], currency: "NGN" });
  });

  it("reads one listing by slug, and treats an impossible slug as not found without a query", async () => {
    const db = fakeDb([row]);
    expect(await getListing("palm-court-lekki", db as never)).toEqual(row);
    expect(db.query).toHaveBeenCalledWith(GET_LISTING_SQL, ["palm-court-lekki"]);
    db.query.mockClear();
    expect(await getListing("Palm Court", db as never)).toBeNull();
    expect(await getListing("a".repeat(201), db as never)).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
    expect(await getListing("gone", fakeDb([]) as never)).toBeNull();
  });

  it("reports a database failure by its code only", async () => {
    const db = { query: vi.fn(async () => Promise.reject(Object.assign(new Error("password for listings_website"), { code: "28P01" }))) };
    const error = await listListings(db as never).catch((e) => e);
    expect(error).toBeInstanceOf(ListingsDbError);
    expect(error.code).toBe("28P01");
    expect(error.message).not.toContain("password");
  });
});
