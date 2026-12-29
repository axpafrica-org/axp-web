import type pg from "pg";
import { env } from "../_core/env";
import { getPool, pgErrorCode } from "./pg";

/**
 * Website listings from the axp_listings database.
 *
 * The AXP CRM's Properties module writes an estate here when an SPG Senior
 * approves it for the website, and removes it when it is unpublished. The
 * website reads `public.published_properties` as `listings_website`, a role
 * that can SELECT that view and nothing else, so drafts, pending changes and
 * internal notes never reach this server.
 *
 * The view's first fourteen columns are the shape /api/properties has always
 * returned, so the client needs no change to read them.
 */

/** One published listing, in the shape /api/properties returns. */
export type Listing = {
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  location: string | null;
  city: string | null;
  state: string | null;
  price: number | null;
  currency: string;
  bedrooms: number | null;
  bathrooms: number | null;
  property_type: string | null;
  images: unknown;
  features: unknown;
};

export const LISTING_COLUMNS =
  "slug, title, summary, description, location, city, state, price, currency, bedrooms, bathrooms, property_type, images, features";

export const LIST_LISTINGS_SQL = `select ${LISTING_COLUMNS}
from public.published_properties
order by published_at desc, title asc`;

export const GET_LISTING_SQL = `select ${LISTING_COLUMNS}
from public.published_properties
where slug = $1
limit 1`;

/** The CRM's own rule for a listing's web address. */
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class ListingsDbError extends Error {
  /** Postgres error code only -- the message can quote values. */
  readonly code: string;
  constructor(code: string) {
    super(`Listings database read failed (${code}).`);
    this.name = "ListingsDbError";
    this.code = code;
  }
}

type Queryable = Pick<pg.Pool, "query">;

export function isListingsDbConfigured() {
  return Boolean(env.LISTINGS_DB_URL);
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asNumber = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const asText = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** One view row in the shape the client already reads. */
export function toProperty(row: Record<string, unknown>): Listing {
  return {
    slug: String(row.slug),
    title: String(row.title),
    summary: asText(row.summary),
    description: asText(row.description),
    location: asText(row.location),
    city: asText(row.city),
    state: asText(row.state),
    price: asNumber(row.price),
    currency: asText(row.currency) ?? "NGN",
    bedrooms: asNumber(row.bedrooms),
    bathrooms: asNumber(row.bathrooms),
    property_type: asText(row.property_type),
    images: asArray(row.images),
    features: asArray(row.features)
  };
}

/** Every published listing, newest first. */
export async function listListings(db: Queryable = getPool(env.LISTINGS_DB_URL)): Promise<Listing[]> {
  try {
    const { rows } = await db.query(LIST_LISTINGS_SQL);
    return rows.map(toProperty);
  } catch (error) {
    throw new ListingsDbError(pgErrorCode(error));
  }
}

/**
 * One published listing by slug, or null. A slug that could never be a
 * listing's web address reads as "not found" without a query.
 */
export async function getListing(
  slug: string,
  db: Queryable = getPool(env.LISTINGS_DB_URL)
): Promise<Listing | null> {
  if (slug.length > 200 || !SLUG_PATTERN.test(slug)) return null;
  try {
    const { rows } = await db.query(GET_LISTING_SQL, [slug]);
    return rows[0] ? toProperty(rows[0]) : null;
  } catch (error) {
    throw new ListingsDbError(pgErrorCode(error));
  }
}
