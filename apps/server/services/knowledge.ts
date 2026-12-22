/**
 * Where the Knowledge Centre's articles come from.
 *
 * Nowhere at the moment. They used to come from the old CRM's Supabase, which
 * has been off since December 2026 (#81), and the new CRM does not send any to
 * the website yet. Until it does, the site shows its built-in guides
 * (apps/client/src/data/knowledge.ts).
 *
 * To bring articles back, read them in `listKnowledge` and have
 * `isKnowledgeConfigured` say when that source is set, the way listings-db.ts
 * does for estates. /api/knowledge, the article pages, the event card on the
 * home page and the article sitemap all go through this file.
 */

export type KnowledgePost = {
  slug: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  cover_image_url: string | null;
  tags: string[];
  published_at: string | null;
  author_name: string | null;
  // Set when the post is an event; null for an ordinary article.
  event_starts_at: string | null;
  event_location: string | null;
  cta_url: string | null;
  cta_label: string | null;
};

export function isKnowledgeConfigured(): boolean {
  return false;
}

/** Published posts, newest first. Never drafts: visitors see all of these. */
export async function listKnowledge(): Promise<KnowledgePost[]> {
  return [];
}

/** One published post, identified by its public slug. */
export async function getKnowledgePost(slug: string): Promise<KnowledgePost | null> {
  return (await listKnowledge()).find((post) => post.slug === slug) ?? null;
}
