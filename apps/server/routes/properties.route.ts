import { Hono, type Context } from "hono";
import { apiFailure, apiSuccess } from "@repo/shared/http";
import { CrmUnconfiguredError, getProperty, isCrmConfigured, listProperties } from "../services/axp-crm";
import { ListingsDbError, getListing, isListingsDbConfigured, listListings } from "../services/listings-db";

/**
 * GET /api/properties         — published listings, edited in the AXP CRM.
 * GET /api/properties/:slug   — one listing.
 *
 * Public: these are marketing listings. With LISTINGS_DB_URL set they come
 * from the axp_listings database, which holds only estates an SPG Senior
 * approved in the CRM's Properties module (services/listings-db.ts). Without
 * it, the old read from the CRM's Supabase still answers, so a server that
 * has not been given the new setting behaves as before.
 */
export const propertiesRouter = new Hono();

propertiesRouter.get("", listHandler);
propertiesRouter.get("/", listHandler);
propertiesRouter.get("/:slug", detailHandler);

const unavailable = (c: Context) =>
  c.json(apiFailure("LISTINGS_UNAVAILABLE", "Listings are temporarily unavailable."), 502);

async function listHandler(c: Context) {
  if (isListingsDbConfigured()) {
    try {
      return c.json(apiSuccess({ properties: await listListings(), source: "listings" }));
    } catch (error) {
      // The code only: a database message can quote values.
      const code = error instanceof ListingsDbError ? error.code : "unknown";
      console.error(`[properties] could not read the listings database (${code})`);
      return unavailable(c);
    }
  }

  // Not configured is not an error the visitor caused, and the page has its
  // own empty state -- so say so plainly rather than showing a failure.
  if (!isCrmConfigured()) {
    return c.json(apiSuccess({ properties: [], source: "unconfigured" }));
  }

  try {
    const properties = await listProperties();
    return c.json(apiSuccess({ properties, source: "crm" }));
  } catch (error) {
    if (error instanceof CrmUnconfiguredError) {
      return c.json(apiSuccess({ properties: [], source: "unconfigured" }));
    }
    // The CRM's own words go to the server log, never to the visitor.
    console.error("[properties] could not reach the AXP CRM:", error);
    return unavailable(c);
  }
}

async function detailHandler(c: Context) {
  const slug = c.req.param("slug");
  if (!slug) {
    return c.json(apiFailure("INVALID_SLUG", "No listing was specified."), 400);
  }

  if (isListingsDbConfigured()) {
    try {
      return c.json(apiSuccess({ property: await getListing(slug), source: "listings" }));
    } catch (error) {
      const code = error instanceof ListingsDbError ? error.code : "unknown";
      console.error(`[properties] could not read the listings database (${code})`);
      return unavailable(c);
    }
  }

  if (!isCrmConfigured()) {
    return c.json(apiSuccess({ property: null, source: "unconfigured" }));
  }

  try {
    const property = await getProperty(slug);
    return c.json(apiSuccess({ property, source: "crm" }));
  } catch (error) {
    if (error instanceof CrmUnconfiguredError) {
      return c.json(apiSuccess({ property: null, source: "unconfigured" }));
    }
    console.error("[properties] could not reach the AXP CRM:", error);
    return unavailable(c);
  }
}
