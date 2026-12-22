import { Hono, type Context } from "hono";
import { apiFailure, apiSuccess } from "@repo/shared/http";
import { getKnowledgePost, isKnowledgeConfigured, listKnowledge } from "../services/knowledge";

/**
 * GET /api/knowledge       — the Knowledge Centre's published posts.
 * GET /api/knowledge/:slug — one published article or event.
 *
 * Public: these are marketing articles. services/knowledge.ts says where they
 * come from and returns published posts only.
 */
export const knowledgeRouter = new Hono();

knowledgeRouter.get("", listHandler);
knowledgeRouter.get("/", listHandler);
knowledgeRouter.get("/:slug", detailHandler);

async function listHandler(c: Context) {
  // Not configured is not an error the visitor caused, and the page has its own
  // fallback content -- so say so plainly and let the client fall back rather
  // than showing a failure on a marketing page.
  if (!isKnowledgeConfigured()) {
    return c.json(apiSuccess({ posts: [], source: "unconfigured" }));
  }

  try {
    const posts = await listKnowledge();
    return c.json(apiSuccess({ posts, source: "crm" }));
  } catch (error) {
    // The source's own words go to the server log, never to the visitor.
    console.error("[knowledge] could not read the articles:", error);
    return c.json(
      apiFailure("KNOWLEDGE_UNAVAILABLE", "The Knowledge Centre is temporarily unavailable."),
      502
    );
  }
}

async function detailHandler(c: Context) {
  const slug = c.req.param("slug");
  if (!slug) {
    return c.json(apiFailure("INVALID_SLUG", "No article was specified."), 400);
  }

  if (!isKnowledgeConfigured()) {
    return c.json(apiSuccess({ post: null, source: "unconfigured" }));
  }

  try {
    const post = await getKnowledgePost(slug);
    return c.json(apiSuccess({ post, source: "crm" }));
  } catch (error) {
    console.error("[knowledge] could not read the articles:", error);
    return c.json(
      apiFailure("KNOWLEDGE_UNAVAILABLE", "The Knowledge Centre is temporarily unavailable."),
      502
    );
  }
}
