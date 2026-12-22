// Writes the sitemaps after the build and points dist/robots.txt at them.
//
// dist/sitemap.xml is an index of three: sitemap-pages.xml, written here with
// the site's fixed pages, and sitemap-estates.xml and sitemap-articles.xml,
// which the API answers from what is published in the CRM right now
// (apps/server/routes/sitemap.route.ts). If the API is down, the fixed pages
// still work.
//
// The pages come from the routes in src/App.tsx. The address comes from the
// structured data in dist/index.html, which site-url.ts filled in, so the two
// always agree. A build that doesn't know its address gets no sitemap.
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import { parse } from "@babel/parser";
import _traverse from "@babel/traverse";
import * as t from "@babel/types";

const traverse = _traverse.default ?? _traverse;

const DEFAULT_INPUT = "src/App.tsx";
const DIST = "dist";
const SITEMAPS = ["/sitemap-pages.xml", "/sitemap-estates.xml", "/sitemap-articles.xml"];
// Routes that render one of these only send the visitor somewhere else.
const REDIRECT_ELEMENTS = new Set(["Navigate", "PortalRedirect"]);
const EXCLUDED_PREFIXES = ["/api", "/assets", "/publish", "/.well-known", "/auth", "/dashboard", "/register"];
const EXCLUDED_FILES = new Set([
  "/favicon.ico",
  "/manifest.json",
  "/robots.txt",
  "/sitemap.xml",
]);

function normalizeRoutePath(routePath) {
  const trimmed = String(routePath ?? "").trim();
  if (!trimmed || trimmed === "*") {
    return null;
  }

  const withoutHash = trimmed.split("#", 1)[0];
  const withoutQuery = withoutHash.split("?", 1)[0];
  const normalized = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

function isIndexableStaticRoute(routePath) {
  if (!routePath || routePath.includes(":") || routePath.includes("*")) {
    return false;
  }

  const lower = routePath.toLowerCase();
  if (EXCLUDED_FILES.has(lower)) {
    return false;
  }

  return !EXCLUDED_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`));
}

function staticStringFromJSXAttribute(attribute) {
  if (!attribute || !t.isJSXAttribute(attribute)) {
    return null;
  }

  const value = attribute.value;
  if (t.isStringLiteral(value)) {
    return value.value;
  }
  if (t.isJSXExpressionContainer(value) && t.isStringLiteral(value.expression)) {
    return value.expression.value;
  }
  return null;
}

function jsxName(node) {
  if (t.isJSXIdentifier(node)) {
    return node.name;
  }
  if (t.isJSXMemberExpression(node)) {
    return jsxName(node.property);
  }
  return "";
}

function attributeNamed(openingElement, name) {
  return openingElement.attributes.find((attribute) => (
    t.isJSXAttribute(attribute) && t.isJSXIdentifier(attribute.name) && attribute.name.name === name
  ));
}

function isRedirect(openingElement) {
  const value = attributeNamed(openingElement, "element")?.value;
  return (
    t.isJSXExpressionContainer(value) &&
    t.isJSXElement(value.expression) &&
    REDIRECT_ELEMENTS.has(jsxName(value.expression.openingElement.name))
  );
}

export function collectSitemapRoutesFromSource(source, filename = DEFAULT_INPUT) {
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
    sourceFilename: filename,
  });

  const routes = new Set();

  traverse(ast, {
    JSXOpeningElement(path) {
      if (jsxName(path.node.name) !== "Route" || isRedirect(path.node)) {
        return;
      }

      const routePath = normalizeRoutePath(staticStringFromJSXAttribute(attributeNamed(path.node, "path")));

      if (isIndexableStaticRoute(routePath)) {
        routes.add(routePath);
      }
    },
  });

  return Array.from(routes).sort((a, b) => {
    if (a === "/") return -1;
    if (b === "/") return 1;
    return a.localeCompare(b);
  });
}

/** The address site-url.ts put in the page's structured data, or null. */
export function siteUrlFromHtml(html) {
  const json = html.match(/<script id="structured-data-jsonld"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  return (json && JSON.parse(json).url) || null;
}

export function buildSitemap(siteUrl, routes) {
  const entries = routes.map((route) => `  <url><loc>${new URL(route, siteUrl).href}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    ""
  ].join("\n");
}

export function buildSitemapIndex(siteUrl) {
  const entries = SITEMAPS.map((path) => `  <sitemap><loc>${new URL(path, siteUrl).href}</loc></sitemap>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</sitemapindex>",
    ""
  ].join("\n");
}

export function addSitemapToRobots(robots, siteUrl) {
  const line = `Sitemap: ${new URL("/sitemap.xml", siteUrl).href}`;
  return robots.includes(line) ? robots : `${robots.trimEnd()}\n\n${line}\n`;
}

function run() {
  const dist = resolve(process.cwd(), DIST);
  const siteUrl = siteUrlFromHtml(readFileSync(resolve(dist, "index.html"), "utf-8"));
  if (!siteUrl) {
    console.log("[sitemap] skipped: this build doesn't know its address (see site-url.ts)");
    return;
  }

  const routes = collectSitemapRoutesFromSource(readFileSync(resolve(process.cwd(), DEFAULT_INPUT), "utf-8"));
  writeFileSync(resolve(dist, "sitemap-pages.xml"), buildSitemap(siteUrl, routes));
  writeFileSync(resolve(dist, "sitemap.xml"), buildSitemapIndex(siteUrl));

  const robotsPath = resolve(dist, "robots.txt");
  writeFileSync(robotsPath, addSitemapToRobots(readFileSync(robotsPath, "utf-8"), siteUrl));
  console.log(`[sitemap] wrote ${routes.length} pages for ${siteUrl}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run();
}
