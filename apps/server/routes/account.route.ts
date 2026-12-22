import { Hono, type Context } from "hono";
import { z } from "zod";
import { apiFailure, apiSuccess } from "@repo/shared/http";
import {
  CrmRequestError,
  CrmUnconfiguredError,
  getAccountUser,
  isCrmConfigured,
  refreshAccountSession,
  resendConfirmation,
  signOutAccount
} from "../services/axp-crm";

/**
 * Website accounts, backed by the AXP CRM's Supabase Auth. Retired: customers
 * now sign in to the customer portal (app.axpafrica.com, portal plan decision 4),
 * so sign-up and sign-in answer 410 ACCOUNTS_MOVED. Existing accounts and their
 * data are left as they are until AXP decides what to keep.
 *
 * POST /api/account/sign-up               410, accounts moved to the portal
 * POST /api/account/sign-in               410, accounts moved to the portal
 * POST /api/account/refresh               refresh token -> new session
 * GET  /api/account/me                    Bearer access token -> user
 * POST /api/account/sign-out              Bearer access token -> revoked
 * POST /api/account/resend-confirmation   re-send the sign-up email
 *
 * The browser holds the session tokens; the CRM key stays here.
 */
export const accountRouter = new Hono();

const RefreshSchema = z.object({ refreshToken: z.string().min(1) });
const ResendSchema = z.object({ email: z.string().trim().email().max(200) });

// Where the confirmation email's link lands. The CRM's Supabase Auth must list
// this URL under Redirect URLs, or the link falls back to the CRM's Site URL.
function confirmationRedirect(c: Context) {
  return `${new URL(c.req.url).origin}/auth`;
}

function bearerToken(c: Context) {
  const header = c.req.header("Authorization");
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
}

async function readJson(c: Context): Promise<unknown> {
  return (await c.req.json().catch(() => null)) ?? {};
}

function invalid(c: Context, parsed: { error: z.ZodError }) {
  return c.json(apiFailure("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Please check the form."), 400);
}

// The CRM refused the token or credentials themselves (as opposed to being
// down or rate-limiting us).
function isAuthRefusal(error: unknown) {
  return error instanceof CrmRequestError && [400, 401, 403].includes(error.status);
}

function unavailable(c: Context, error: unknown, what: string) {
  if (!(error instanceof CrmUnconfiguredError)) {
    console.error(`[account] ${what} failed:`, error);
  }
  return c.json(apiFailure("ACCOUNTS_UNAVAILABLE", "Accounts are unavailable just now. Please try again shortly."), 503);
}

// The customer portal, where website accounts moved.
const PORTAL_SIGN_IN = "https://app.axpafrica.com/sign-in";

function moved(c: Context) {
  return c.json(
    apiFailure("ACCOUNTS_MOVED", `Website accounts have moved. Sign in to your HomeReady account at ${PORTAL_SIGN_IN}.`),
    410
  );
}

// Registered before the CRM check so they answer even with the CRM unconfigured.
accountRouter.post("/sign-up", moved);
accountRouter.post("/sign-in", moved);

accountRouter.use("*", async (c, next) => {
  if (!isCrmConfigured()) {
    return unavailable(c, new CrmUnconfiguredError(), "request");
  }
  await next();
});

accountRouter.post("/refresh", async (c) => {
  const parsed = RefreshSchema.safeParse(await readJson(c));
  if (!parsed.success) return invalid(c, parsed);

  try {
    return c.json(apiSuccess({ session: await refreshAccountSession(parsed.data.refreshToken) }));
  } catch (error) {
    if (isAuthRefusal(error)) {
      return c.json(apiFailure("SESSION_EXPIRED", "Please sign in again."), 401);
    }
    return unavailable(c, error, "refresh");
  }
});

accountRouter.get("/me", async (c) => {
  const token = bearerToken(c);
  if (!token) return c.json(apiFailure("UNAUTHORIZED", "Please sign in."), 401);

  try {
    return c.json(apiSuccess({ user: await getAccountUser(token) }));
  } catch (error) {
    if (isAuthRefusal(error)) {
      return c.json(apiFailure("UNAUTHORIZED", "Please sign in."), 401);
    }
    return unavailable(c, error, "session check");
  }
});

accountRouter.post("/sign-out", async (c) => {
  const token = bearerToken(c);
  // Signing out always succeeds for the visitor: the browser forgets the
  // session either way, and a token the CRM no longer knows is already dead.
  if (token) {
    await signOutAccount(token).catch(() => undefined);
  }
  return c.json(apiSuccess({ signedOut: true }));
});

accountRouter.post("/resend-confirmation", async (c) => {
  const parsed = ResendSchema.safeParse(await readJson(c));
  if (!parsed.success) return invalid(c, parsed);

  // Same answer whether or not the address has an account, so this cannot be
  // used to find out who has signed up.
  await resendConfirmation(parsed.data.email, confirmationRedirect(c)).catch((error) => {
    console.error("[account] resend confirmation failed:", error);
  });
  return c.json(apiSuccess({ sent: true }));
});
