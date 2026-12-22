// /api/knowledge while articles have no source. The old CRM is switched off, so
// nothing may call it, even on a server that still has its address and key.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.AXP_CRM_URL = "https://crm.test";
process.env.AXP_CRM_ANON_KEY = "anon-key";

const fetchMock = vi.fn();
let app: { fetch: (req: Request) => Response | Promise<Response> };

const get = (path: string) => app.fetch(new Request(`http://localhost${path}`));

describe("articles without a source", () => {
  beforeAll(async () => {
    vi.stubGlobal("fetch", fetchMock);
    app = (await import("../_core/create-app")).default;
  });
  beforeEach(() => fetchMock.mockReset());
  afterAll(() => vi.unstubAllGlobals());

  it("answers 200 with no posts, so the page keeps its built-in guides", async () => {
    const res = await get("/api/knowledge");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, data: { posts: [], source: "unconfigured" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 200 with no article for a detail route", async () => {
    const res = await get("/api/knowledge/example-article");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, data: { post: null, source: "unconfigured" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers a valid article sitemap", async () => {
    const res = await get("/api/sitemap/articles");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<loc>https://www.axpafrica.com/knowledge</loc>");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
