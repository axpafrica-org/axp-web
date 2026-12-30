import { Hono, type Context } from "hono";
import { apiFailure } from "@repo/shared/http";

/**
 * Website accounts have moved to the customer portal (app.axpafrica.com,
 * portal plan decision 4). Every endpoint they had answers 410 ACCOUNTS_MOVED
 * and points there. Nothing is looked up and no other service is called.
 */
export const accountRouter = new Hono();

// The customer portal, where website accounts moved.
const PORTAL_SIGN_IN = "https://app.axpafrica.com/sign-in";

function moved(c: Context) {
  return c.json(
    apiFailure("ACCOUNTS_MOVED", `Website accounts have moved. Sign in to your HomeReady account at ${PORTAL_SIGN_IN}.`),
    410
  );
}

accountRouter.post("/sign-up", moved);
accountRouter.post("/sign-in", moved);
accountRouter.post("/refresh", moved);
accountRouter.get("/me", moved);
accountRouter.post("/sign-out", moved);
accountRouter.post("/resend-confirmation", moved);
