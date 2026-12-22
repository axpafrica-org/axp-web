import type { Plugin } from "vite";

const LIVE_SITE_URL = "https://www.axpafrica.com";
const PLACEHOLDER = "__SITE_URL__";

type Env = Record<string, string | undefined>;

/**
 * The address this build will be served at, or null when the build can't tell.
 * Only a production build on Vercel claims the live address.
 */
export function resolveSiteUrl(env: Env): string | null {
  if (env.VITE_SITE_URL) return new URL(env.VITE_SITE_URL).origin;
  if (env.VERCEL_ENV === "production") return LIVE_SITE_URL;
  const vercelHost = env.VERCEL_BRANCH_URL || env.VERCEL_URL;
  return vercelHost ? new URL(`https://${vercelHost}`).origin : null;
}

/** Fills the address in index.html's structured data, or drops the field when it is unknown. */
export function fillSiteUrl(html: string, siteUrl: string | null): string {
  if (siteUrl) return html.split(PLACEHOLDER).join(siteUrl);
  return html.replace(/,\s*"url":\s*"__SITE_URL__"/, "");
}

export function siteUrlPlugin(env: Env): Plugin {
  const siteUrl = resolveSiteUrl(env);
  return {
    name: "site-url",
    transformIndexHtml: (html) => fillSiteUrl(html, siteUrl),
    // Shown in the build log, so a missing address is easy to spot.
    buildStart() {
      console.log(siteUrl ? `[site-url] ${siteUrl}` : "[site-url] not set, leaving it out of index.html");
    }
  };
}
