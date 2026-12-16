import { Hono, type Context } from "hono";
import { z } from "zod";
import { apiSuccess } from "@repo/shared/http";
import { isAnalyticsDbConfigured, trackEvent } from "../services/analytics-db";

/**
 * POST /api/track — one piece of website activity, into the analytics database.
 *
 * Public, and silent on failure by design (see the client side, lib/track.ts):
 * a lost analytics event is a rounding error, never something a visitor
 * should see a message about.
 */
export const trackRouter = new Hono();

const TrackSchema = z.object({
  eventType: z.enum(["page_view", "click", "enquiry_submitted", "signup_completed"]),
  sessionId: z.string().trim().min(1).max(100),
  path: z.string().trim().max(300).optional(),
  label: z.string().trim().max(200).optional(),
  targetSlug: z.string().trim().max(200).optional(),
  referrer: z.string().trim().max(300).optional(),
  deviceType: z.enum(["mobile", "tablet", "desktop"]).optional()
});

trackRouter.post("", handler);
trackRouter.post("/", handler);

async function handler(c: Context) {
  const body = await c.req.json().catch(() => null);
  const parsed = TrackSchema.safeParse(body ?? {});

  // Malformed is still success from the visitor's side of things -- nothing
  // about tracking should ever surface as an error on a marketing page.
  if (!parsed.success || !isAnalyticsDbConfigured()) {
    return c.json(apiSuccess({ recorded: false }));
  }

  void Promise.resolve().then(() => trackEvent(parsed.data)).catch(() => undefined);
  return c.json(apiSuccess({ recorded: true }));
}
