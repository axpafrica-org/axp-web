/**
 * The AXP customer portal, where customers sign in to follow their HomeReady
 * progress (portal plan decision 4: one AXP account; website accounts retired).
 * VITE_PORTAL_URL points the dev site at the dev portal; production uses the
 * default.
 */
export const PORTAL_URL = (import.meta.env.VITE_PORTAL_URL || "https://app.axpafrica.com").replace(/\/+$/, "");

export function portalHref(path: "/" | "/sign-in" | "/sign-up" = "/"): string {
  return path === "/" ? `${PORTAL_URL}/` : `${PORTAL_URL}${path}`;
}
