import assert from "node:assert/strict";
import {
  addSitemapToRobots,
  buildSitemap,
  buildSitemapIndex,
  collectSitemapRoutesFromSource,
  siteUrlFromHtml,
} from "./generate-sitemap.mjs";

const source = `
  import { Routes, Route } from "react-router-dom";

  export function App() {
    return (
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path={"pricing"} element={<Pricing />} />
        <Route path="/blog/:slug" element={<Post />} />
        <Route path="/api/todos" element={<Api />} />
        <Route path="/assets/app.js" element={<Asset />} />
        <Route path="/publish/websiteBadge.js" element={<Publish />} />
        <Route path="/.well-known/acme-challenge/x" element={<WellKnown />} />
        <Route path="/old-about" element={<Navigate to="/about" replace />} />
        <Route path="/sign-in" element={<PortalRedirect to="/sign-in" />} />
        <Route path="/robots.txt" element={<Robots />} />
        <Route path="/sitemap.xml" element={<Sitemap />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    );
  }
`;

assert.deepEqual(collectSitemapRoutesFromSource(source), ["/", "/about", "/pricing"]);

const html = (data) =>
  `<script id="structured-data-jsonld" type="application/ld+json">${JSON.stringify(data)}</script>`;
assert.equal(siteUrlFromHtml(html({ url: "https://www.example.com" })), "https://www.example.com");
assert.equal(siteUrlFromHtml(html({ name: "No address" })), null);

const sitemap = buildSitemap("https://www.example.com", ["/", "/about"]);
assert.ok(sitemap.includes("<loc>https://www.example.com/</loc>"));
assert.ok(sitemap.includes("<loc>https://www.example.com/about</loc>"));

const index = buildSitemapIndex("https://www.example.com");
for (const name of ["pages", "estates", "articles"]) {
  assert.ok(index.includes(`<sitemap><loc>https://www.example.com/sitemap-${name}.xml</loc></sitemap>`));
}

const robots = addSitemapToRobots("User-agent: *\nAllow: /\n", "https://www.example.com");
assert.equal(robots, "User-agent: *\nAllow: /\n\nSitemap: https://www.example.com/sitemap.xml\n");
assert.equal(addSitemapToRobots(robots, "https://www.example.com"), robots);

console.log("[sitemap:test] ok");
