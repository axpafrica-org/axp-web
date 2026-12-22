import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { knowledgeItems, type KnowledgeItem } from "./knowledge";

/**
 * The Knowledge Centre's articles.
 *
 * Falls back to the built-in list, which is what shows today: the server has no
 * source of articles for now (apps/server/services/knowledge.ts). Once it has
 * one, the static items keep showing until somebody publishes a real post, and
 * from then on the published posts win.
 *
 * Goes through `apiFetch`, and therefore through the site's own server.
 * Frontend code never talks to the CRM directly: AGENTS.md forbids it.
 */

export type KnowledgePost = {
  slug: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  cover_image_url: string | null;
  tags: unknown;
  published_at: string | null;
  author_name: string | null;
  event_starts_at: string | null;
  event_location: string | null;
  cta_url: string | null;
  cta_label: string | null;
};

// Only https links are rendered as buttons. The CRM already refuses anything
// else; checking again here means a bad row can never become a javascript: or
// plain-http link on the public site.
const safeHttps = (value: string | null): string | null =>
  value && /^https:\/\/\S+$/i.test(value.trim()) ? value.trim() : null;

// The current CRM schema stores an event's start but not its end time or
// enquiry numbers. Keep brief-specific additions keyed by slug so they cannot
// leak onto later events; these can move into the CMS when those fields exist.
const eventExtras: Record<string, { endsAt?: string; contactNumbers?: string[] }> = {
  "my-land-my-home-homeready-training": {
    endsAt: "2026-10-17T17:00:00+01:00",
    contactNumbers: ["0707 460 9612", "0707 460 9611"]
  }
};

// The CRM stores a post; the page renders a card. `type` comes from the first
// tag, because that is what the filter row is built from, and the read time is
// estimated from the excerpt at a middling 200 words a minute -- an honest
// guess, and better than an empty line where a reader expects one.
export function toKnowledgeItem(post: KnowledgePost, index = 0): KnowledgeItem {
  const tags = Array.isArray(post.tags) ? (post.tags as string[]) : [];
  const words = (post.body ?? post.excerpt ?? "").trim().split(/\s+/).filter(Boolean).length;
  return {
    type: tags[0] ?? (post.event_starts_at ? "Events" : "Housing guides"),
    title: post.title,
    read: `${Math.max(1, Math.round(words / 200))} min`,
    featured: index === 0,
    slug: post.slug,
    image: safeHttps(post.cover_image_url) ?? undefined,
    excerpt: post.excerpt ?? undefined,
    body: post.body ?? undefined,
    author: post.author_name ?? undefined,
    publishedAt: post.published_at ?? undefined,
    event: post.event_starts_at
      ? {
          startsAt: post.event_starts_at,
          ...eventExtras[post.slug],
          location: post.event_location,
          ctaUrl: safeHttps(post.cta_url),
          ctaLabel: post.cta_label
        }
      : undefined
  };
}

export function useKnowledge() {
  const [items, setItems] = useState<KnowledgeItem[]>(knowledgeItems);
  const [source, setSource] = useState<"fallback" | "crm">("fallback");

  useEffect(() => {
    let cancelled = false;

    apiFetch("/knowledge")
      .then(async (response) => {
        if (!response.ok) return;
        const payload = (await response.json()) as
          | { ok: true; data: { posts: KnowledgePost[] } }
          | { ok: false };
        if (cancelled || !payload.ok) return;

        const posts = payload.data.posts ?? [];
        // An empty list means nothing is published yet, not that the fetch
        // failed -- so keep the fallback rather than emptying the page.
        if (posts.length === 0) return;

        setItems(posts.map((post, index) => toKnowledgeItem(post, index)));
        setSource("crm");
      })
      .catch(() => {
        // Already surfaced by apiFetch's shared error handling; the page simply
        // keeps the content it has.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { items, source };
}

type DetailStatus = "loading" | "empty" | "unavailable" | "ready";

export function useKnowledgePost(slug: string | undefined) {
  const [post, setPost] = useState<KnowledgeItem | null>(null);
  const [status, setStatus] = useState<DetailStatus>("loading");

  useEffect(() => {
    if (!slug) {
      setStatus("empty");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    apiFetch(`/knowledge/${encodeURIComponent(slug)}`, { notify: false })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          setStatus("unavailable");
          return;
        }
        const payload = (await response.json()) as
          | { ok: true; data: { post: KnowledgePost | null; source: "crm" | "unconfigured" } }
          | { ok: false };
        if (cancelled || !payload.ok || !payload.data.post) {
          setStatus("empty");
          return;
        }
        setPost(toKnowledgeItem(payload.data.post));
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("unavailable");
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return { post, status };
}
