/**
 * Query-param context for /register. Used for page copy and analytics labels.
 * Not stored on the lead row (axp_leads schema is owned by the backoffice).
 */
export type RegisterContext = {
  from: string;
  slug: string;
  route: string;
  /** Analytics label: the `from` value, or empty when none. */
  label: string | undefined;
};

export function readRegisterContext(search: string): RegisterContext {
  const params = new URLSearchParams(search);
  const from = (params.get("from") ?? "").trim();
  const slug = (params.get("slug") ?? "").trim();
  const route = (params.get("route") ?? "").trim();
  return {
    from,
    slug,
    route,
    label: from || undefined
  };
}
