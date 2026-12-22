// /api/sitemap/* with the listings database and the articles mocked: published
// pages only, an address for each site, and a 503 when a source is down.

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isListingsDbConfigured: vi.fn(),
  listListings: vi.fn(),
  isKnowledgeConfigured: vi.fn(),
  listKnowledge: vi.fn(),
  listProperties: vi.fn()
}));

vi.mock("../services/listings-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/listings-db")>()),
  isListingsDbConfigured: mocks.isListingsDbConfigured,
  listListings: mocks.listListings
}));

vi.mock("../services/axp-crm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/axp-crm")>()),
  listProperties: mocks.listProperties
}));

vi.mock("../services/knowledge", () => ({
  isKnowledgeConfigured: mocks.isKnowledgeConfigured,
  listKnowledge: mocks.listKnowledge,
  getKnowledgePost: vi.fn()
}));

import { ListingsDbError } from "../services/listings-db";
import app from "../_core/create-app";

const get = async (path: string) => {
  const response = await app.fetch(new Request(`http://localhost/api/sitemap${path}`));
  const body = await response.text();
  return {
    status: response.status,
    type: response.headers.get("content-type"),
    body,
    addresses: [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
  };
};

describe("GET /api/sitemap", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.isListingsDbConfigured.mockReturnValue(true);
    mocks.isKnowledgeConfigured.mockReturnValue(true);
  });

  it("lists published estates under the live address by default", async () => {
    mocks.listListings.mockResolvedValue([{ slug: "palm-court-lekki" }]);
    const res = await get("/estates");
    expect(res.status).toBe(200);
    expect(res.type).toContain("application/xml");
    expect(res.addresses).toEqual([
      "https://www.axpafrica.com/home-ownership-opportunities",
      "https://www.axpafrica.com/opportunities/palm-court-lekki"
    ]);
  });

  it("uses the dev address for the dev site and refuses any other name", async () => {
    mocks.listListings.mockResolvedValue([{ slug: "palm-court-lekki" }]);
    expect((await get("/estates?site=dev")).addresses).toContain("https://dev.axpafrica.com/opportunities/palm-court-lekki");
    expect((await get("/estates?site=https://example.com")).status).toBe(400);
    expect((await get("/estates?site=constructor")).status).toBe(400);
  });

  it("still answers a valid sitemap with no published estates", async () => {
    mocks.listListings.mockResolvedValue([]);
    expect((await get("/estates")).addresses).toEqual(["https://www.axpafrica.com/home-ownership-opportunities"]);
  });

  it("never falls back to the older CRM listings", async () => {
    mocks.isListingsDbConfigured.mockReturnValue(false);
    expect((await get("/estates")).addresses).toEqual(["https://www.axpafrica.com/home-ownership-opportunities"]);
    expect(mocks.listProperties).not.toHaveBeenCalled();
  });

  it("answers 503 when the listings database cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.listListings.mockRejectedValue(new ListingsDbError("57P01"));
    const res = await get("/estates");
    expect(res.status).toBe(503);
    expect(res.addresses).toEqual([]);
    expect(error).toHaveBeenCalledWith("[sitemap] could not list estates (57P01)");
    error.mockRestore();
  });

  it("lists published articles, escaped", async () => {
    mocks.listKnowledge.mockResolvedValue([{ slug: "first-home" }, { slug: "what's next?" }]);
    expect((await get("/articles")).addresses).toEqual([
      "https://www.axpafrica.com/knowledge",
      "https://www.axpafrica.com/knowledge/first-home",
      "https://www.axpafrica.com/knowledge/what&apos;s%20next%3F"
    ]);
  });

  it("still answers a valid sitemap while articles have no source", async () => {
    mocks.isKnowledgeConfigured.mockReturnValue(false);
    const res = await get("/articles");
    expect(res.status).toBe(200);
    expect(res.addresses).toEqual(["https://www.axpafrica.com/knowledge"]);
  });

  it("answers 503 when the articles cannot be read", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.listKnowledge.mockRejectedValue(new Error("a message that could quote values"));
    expect((await get("/articles")).status).toBe(503);
    expect(error).toHaveBeenCalledWith("[sitemap] could not list articles (unknown)");
    error.mockRestore();
  });
});
