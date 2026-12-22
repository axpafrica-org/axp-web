import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fillSiteUrl, resolveSiteUrl } from "../../site-url";

const indexHtml = readFileSync(path.resolve(__dirname, "../../index.html"), "utf8");

function structuredData(html: string) {
  const json = html.match(/<script id="structured-data-jsonld"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) throw new Error("structured data not found in index.html");
  return JSON.parse(json) as { name: string; url?: string };
}

describe("site address in index.html", () => {
  it.each([
    ["the live build on Vercel", { VERCEL_ENV: "production", VERCEL_URL: "axp-abc.vercel.app" }, "https://www.axpafrica.com"],
    ["a Vercel preview", { VERCEL_ENV: "preview", VERCEL_URL: "axp-abc.vercel.app", VERCEL_BRANCH_URL: "axp-git-dev.vercel.app" }, "https://axp-git-dev.vercel.app"],
    ["the dev site image", { VITE_SITE_URL: "https://dev.axpafrica.com/" }, "https://dev.axpafrica.com"]
  ])("%s uses its own address", (_name, env, expected) => {
    const html = fillSiteUrl(indexHtml, resolveSiteUrl(env));
    expect(structuredData(html).url).toBe(expected);
    expect(html).not.toContain("__SITE_URL__");
  });

  it("leaves the address out when the build can't tell", () => {
    const html = fillSiteUrl(indexHtml, resolveSiteUrl({}));
    expect(structuredData(html)).toMatchObject({ name: "AXP Africa" });
    expect(structuredData(html).url).toBeUndefined();
    expect(html).not.toContain("__SITE_URL__");
  });
});
