import type { VercelRequest, VercelResponse } from "@vercel/node";
import { describe, expect, it, vi } from "vitest";
import vercel from "../../vercel.json";
import { canonicalGuidePaths, renderCanonicalGuideHtml, resolveGuidePage } from "../../api/_canonical-guides";
import { SPA_GUIDE_PAGES } from "../../api/_guides-content-spa";
import guidesSitemap from "../../api/sitemap-guides";
import ssrHandler from "../../api/ssr-meta";
import { GUIDE_SEARCH_META, guideExistsIn } from "../../shared/guide-search-meta";
import { AQUAVO_PRODUCT_CATEGORIES, canonicalProductCategory } from "../../shared/seo-contract";
import { CATEGORY_GUIDE_LINKS, SERVER_ONLY_GUIDES, guidesForCategory } from "../../shared/guide-links";
import { SITE_ROUTES_FOR_TEST } from "./helpers/guide-routes";

const ARABIC = /[\u0600-\u06ff]/;
const SORANI = /[ەێۆڕڵڤ]/;

async function request(url: string) {
  const headers = new Map<string, unknown>();
  let status = 200;
  let body = "";
  const res = {
    headersSent: false,
    writableEnded: false,
    setHeader: vi.fn((k: string, v: unknown) => { headers.set(k.toLowerCase(), v); return res; }),
    getHeader: (k: string) => headers.get(k.toLowerCase()),
    status: vi.fn((s: number) => { status = s; return res; }),
    send: vi.fn((b: unknown) => { body = String(b); return res; }),
    write: vi.fn((b: unknown) => { body += String(b); return true; }),
    end: vi.fn((b?: unknown) => { if (b) body += String(b); return res; }),
  };
  await ssrHandler({ url, headers: { accept: "text/html" }, query: {} } as unknown as VercelRequest, res as unknown as VercelResponse);
  return { status, body, headers };
}

const titleOf = (html: string) => html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";

describe("guide titles in every language", () => {
  it("covers every guide that has an app page, in all three languages", () => {
    for (const path of SITE_ROUTES_FOR_TEST) {
      for (const locale of ["ar", "en", "ckb"] as const) {
        expect(GUIDE_SEARCH_META[path]?.[locale], `${locale} ${path}`).toBeDefined();
      }
    }
    for (const path of Object.keys(SPA_GUIDE_PAGES)) expect(guideExistsIn(path, "en"), path).toBe(true);
  });

  it("writes each title in its own language, unique and of a usable length", () => {
    const seen = new Set<string>();
    for (const [path, entry] of Object.entries(GUIDE_SEARCH_META)) {
      expect(resolveGuidePage(path), path).not.toBeNull();
      for (const [locale, meta] of Object.entries(entry)) {
        const text = meta.title + meta.description;
        if (locale === "en") expect(ARABIC.test(text), `${path} en`).toBe(false);
        if (locale === "ckb") expect(SORANI.test(meta.title) && SORANI.test(meta.description), `${path} ckb`).toBe(true);
        expect(meta.title.endsWith(" | AQUAVO"), meta.title).toBe(true);
        expect(meta.title.length, meta.title).toBeLessThanOrEqual(72);
        expect(meta.description.length, meta.description).toBeLessThanOrEqual(175);
        expect(seen.has(meta.title), meta.title).toBe(false);
        seen.add(meta.title);
      }
    }
  });

  it("serves the English and Kurdish title, not the Arabic one or the homepage's", async () => {
    for (const [locale, path] of [["en", "/guides/feeding-table"], ["ckb", "/guides/aquarium-water-test-guide"], ["en", "/guides/filter-choice"]] as const) {
      const { status, body } = await request(`/${locale}${path}`);
      expect(status).toBe(200);
      expect(titleOf(body).replace(/&amp;/g, "&")).toBe(GUIDE_SEARCH_META[path][locale]!.title);
      expect(body).toContain(`<link rel="canonical" href="https://www.aquavoiq.com/${locale}${path}"`);
    }
  });

  it("sends a language without the guide to that language's guide list", async () => {
    const { status, headers } = await request("/ckb/guides/filter-maintenance");
    expect(status).toBe(307);
    expect(headers.get("location")).toBe("/ckb/guides");
  });

  it("names the same languages in the Arabic page and the sitemap", async () => {
    let xml = "";
    const res = { setHeader: vi.fn(), status: vi.fn(() => res), send: vi.fn((v: unknown) => { xml = String(v); return res; }) };
    guidesSitemap({} as VercelRequest, res as unknown as VercelResponse);
    for (const path of canonicalGuidePaths()) {
      const translated = guideExistsIn(path, "en");
      expect(xml.includes(`<loc>https://www.aquavoiq.com/en${path}</loc>`), path).toBe(translated);
      const html = renderCanonicalGuideHtml(path, resolveGuidePage(path)!.page, "https://www.aquavoiq.com", "x.png");
      expect(html.includes(`href="https://www.aquavoiq.com/en${path}"`), path).toBe(translated);
      expect(html).toContain('hreflang="ar-IQ"');
    }
  });
});

describe("guide links never end in a missing page", () => {
  it("lists exactly the guides the app has no page for", () => {
    const missing = canonicalGuidePaths().filter((path) => !SITE_ROUTES_FOR_TEST.includes(path));
    expect([...SERVER_ONLY_GUIDES].sort()).toEqual(missing.sort());
    for (const path of missing) expect(guideExistsIn(path, "en"), path).toBe(false);
  });

  it("offers English and Kurdish shoppers only guides that exist in their language", () => {
    for (const category of Object.keys(CATEGORY_GUIDE_LINKS)) {
      for (const locale of ["en", "ckb"] as const) {
        const links = guidesForCategory(category, locale);
        expect(links.length, `${category} ${locale}`).toBeGreaterThan(0);
        for (const link of links) expect(guideExistsIn(link.href, locale), link.href).toBe(true);
      }
    }
  });
});

describe("old category addresses", () => {
  it("resolves translated category names to the real category", () => {
    for (const name of ["Water treatment", "Filtration & purification", "Fish food", "Temperature control", "ئامادەکردنی ئاو", "فلتەرکردن و پاککردنەوە", "ڕووناکی", "خۆراکی ماسی"]) {
      expect(AQUAVO_PRODUCT_CATEGORIES as readonly string[], name).toContain(canonicalProductCategory(name));
    }
  });

  it("redirects old short addresses to a category that exists", () => {
    const listing = vercel.redirects.filter((r) => r.destination.startsWith("/products?category="));
    expect(listing.length).toBeGreaterThan(10);
    for (const r of listing) {
      expect(AQUAVO_PRODUCT_CATEGORIES as readonly string[]).toContain(decodeURIComponent(r.destination.split("=")[1]));
    }
  });
});
