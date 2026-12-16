/**
 * Links into /register, the single public sign-up for home-buyer interest.
 * Optional `from` / `slug` / `route` travel as query params for page copy and
 * click analytics; UTM is already captured into sessionStorage by UtmCapture.
 */
export function registerHref(opts?: {
  from?: string;
  slug?: string;
  route?: string;
}): string {
  const params = new URLSearchParams();
  if (opts?.from) params.set("from", opts.from);
  if (opts?.slug) params.set("slug", opts.slug);
  if (opts?.route) params.set("route", opts.route);
  const qs = params.toString();
  return qs ? `/register?${qs}` : "/register";
}
