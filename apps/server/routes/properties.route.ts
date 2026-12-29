import { Hono, type Context } from "hono";
import { apiFailure, apiSuccess } from "@repo/shared/http";
import { ListingsDbError, getListing, isListingsDbConfigured, listListings } from "../services/listings-db";

/**
 * GET /api/properties         — published listings, edited in the AXP CRM.
 * GET /api/properties/:slug   — one listing.
 *
 * Public: these are marketing listings. They come only from the axp_listings
 * database, which holds only estates an SPG Senior approved in the CRM's
 * Properties module (services/listings-db.ts). Without LISTINGS_DB_URL, or
 * when the database cannot be read, both answer 502 and the page shows its
 * "temporarily unavailable" state.
 */
export const propertiesRouter = new Hono();

propertiesRouter.get("", listHandler);
propertiesRouter.get("/", listHandler);
propertiesRouter.get("/:slug", detailHandler);

const unavailable = (c: Context) =>
  c.json(apiFailure("LISTINGS_UNAVAILABLE", "Listings are temporarily unavailable."), 502);

function failed(c: Context, error: unknown) {
  // The code only: a database message can quote values.
  const code = error instanceof ListingsDbError ? error.code : "unknown";
  console.error(`[properties] could not read the listings database (${code})`);
  return unavailable(c);
}

async function listHandler(c: Context) {
  if (!isListingsDbConfigured()) return unavailable(c);

  try {
    return c.json(apiSuccess({ properties: await listListings(), source: "listings" }));
  } catch (error) {
    return failed(c, error);
  }
}

async function detailHandler(c: Context) {
  const slug = c.req.param("slug");
  if (!slug) {
    return c.json(apiFailure("INVALID_SLUG", "No listing was specified."), 400);
  }

  if (!isListingsDbConfigured()) return unavailable(c);

  try {
    return c.json(apiSuccess({ property: await getListing(slug), source: "listings" }));
  } catch (error) {
    return failed(c, error);
  }
}
