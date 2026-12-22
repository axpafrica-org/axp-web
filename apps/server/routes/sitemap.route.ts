import { Hono, type Context } from "hono";
import { apiFailure } from "@repo/shared/http";
import { CrmRequestError, isCrmConfigured, listKnowledge } from "../services/axp-crm";
import { ListingsDbError, isListingsDbConfigured, listListings } from "../services/listings-db";

/**
 * GET /api/sitemap/estates    — the pages of published estates.
 * GET /api/sitemap/articles   — the pages of published Knowledge Centre posts.
 *
 * The site serves these as /sitemap-estates.xml and /sitemap-articles.xml
 * (apps/client/vercel.json, deploy/site/nginx.conf), and its /sitemap.xml lists
 * them next to the fixed pages. They are read on every request, so a page is
 * listed as soon as it is published and dropped as soon as it is not.
 *
 * `?site=` names the site the addresses are for. It is a name, not an address,
 * so nobody can have this server list another website's pages.
 */
export const sitemapRouter = new Hono();

const SITES = new Map([
  ["www", "https://www.axpafrica.com"],
  ["dev", "https://dev.axpafrica.com"]
]);

type Kind = {
  /** The page that lists them. Always included: a sitemap may not be empty. */
  parent: string;
  /** Where one of them lives, e.g. /opportunities/palm-court-lekki. */
  path: string;
  slugs: () => Promise<string[]>;
};

const estates: Kind = {
  parent: "/home-ownership-opportunities",
  path: "/opportunities/",
  // Only the listings database counts: everything in it was approved for the
  // website. The older CRM read behind /api/properties is not used here.
  slugs: async () => (isListingsDbConfigured() ? (await listListings()).map((listing) => listing.slug) : [])
};

const articles: Kind = {
  parent: "/knowledge",
  path: "/knowledge/",
  slugs: async () => (isCrmConfigured() ? (await listKnowledge()).map((post) => post.slug) : [])
};

sitemapRouter.get("/estates", (c) => respond(c, "estates", estates));
sitemapRouter.get("/articles", (c) => respond(c, "articles", articles));

async function respond(c: Context, name: string, kind: Kind) {
  const site = SITES.get(c.req.query("site") ?? "www");
  if (!site) {
    return c.json(apiFailure("UNKNOWN_SITE", "Unknown site."), 400);
  }

  try {
    const paths = (await kind.slugs()).map((slug) => kind.path + encodeURIComponent(slug));
    return c.body(sitemapXml(site, [kind.parent, ...paths]), 200, {
      "Content-Type": "application/xml; charset=utf-8"
    });
  } catch (error) {
    // The code only: a database or CRM message can quote values.
    const code =
      error instanceof ListingsDbError ? error.code : error instanceof CrmRequestError ? error.status : "unknown";
    console.error(`[sitemap] could not list ${name} (${code})`);
    // 503, not an empty list: search engines keep what they know and retry.
    return c.json(apiFailure("SITEMAP_UNAVAILABLE", "This sitemap is temporarily unavailable."), 503);
  }
}

const XML_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

function sitemapXml(site: string, paths: string[]) {
  const entries = paths.map((path) => {
    const address = (site + path).replace(/[&<>"']/g, (character) => XML_ENTITIES[character]);
    return `  <url><loc>${address}</loc></url>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    ""
  ].join("\n");
}
