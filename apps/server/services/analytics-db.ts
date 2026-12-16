import type pg from "pg";
import { env } from "../_core/env";
import { getPool, pgErrorCode } from "./pg";

export type TrackEventInput = {
  eventType: "page_view" | "click" | "enquiry_submitted" | "signup_completed";
  sessionId: string;
  path?: string;
  label?: string;
  targetSlug?: string;
  referrer?: string;
  deviceType?: "mobile" | "tablet" | "desktop";
};

export const INSERT_WEBSITE_EVENT_SQL = `insert into public.website_events
  (event_type, session_id, path, label, target_slug, referrer, device_type, account_id)
values ($1, $2, $3, $4, $5, $6, $7, $8)`;

type Queryable = Pick<pg.Pool, "query">;

export class AnalyticsDbError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(`Analytics database insert failed (${code}).`);
    this.name = "AnalyticsDbError";
    this.code = code;
  }
}

export function isAnalyticsDbConfigured() {
  return Boolean(env.ANALYTICS_DB_URL);
}

export async function insertWebsiteEvent(
  event: TrackEventInput,
  db: Queryable = getPool(env.ANALYTICS_DB_URL)
) {
  try {
    await db.query(INSERT_WEBSITE_EVENT_SQL, [
      event.eventType,
      event.sessionId,
      event.path ?? null,
      event.label ?? null,
      event.targetSlug ?? null,
      event.referrer ?? null,
      event.deviceType ?? null,
      // Website account identity remains intentionally anonymous until the
      // account system moves off the CRM. Never accept an id from the client.
      null
    ]);
  } catch (error) {
    throw new AnalyticsDbError(pgErrorCode(error));
  }
}

/** Best-effort activity recording. Analytics failures never affect a visitor. */
export async function trackEvent(event: TrackEventInput): Promise<void> {
  if (!isAnalyticsDbConfigured()) return;

  try {
    await insertWebsiteEvent(event);
  } catch (error) {
    const code = error instanceof AnalyticsDbError ? error.code : "unknown";
    console.error(`[track] could not write website event (database error ${code})`);
  }
}
