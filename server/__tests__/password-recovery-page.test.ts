import { readFileSync } from "node:fs";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALES, type Locale } from "../../shared/i18n/locales";
import { isKnownSitePath } from "../../shared/site-routes";
import * as recovery from "../utils/password-recovery-page";

const mocks = vi.hoisted(() => ({ query: vi.fn(), runtime: vi.fn() }));
vi.mock("@neondatabase/serverless", () => ({
  neonConfig: {},
  Pool: vi.fn().mockImplementation(function FakePool() { return { query: mocks.query }; }),
}));
vi.mock("../../generated/ssr-preview-runtime.js", () => ({ default: mocks.runtime }));

import stableHandler from "../../api/ssr-meta";
import semanticHandler from "../../api/_ssr-preview-source";
import edgeHandler from "../../api/ssr-preview";
import { renderLocalFallbackHtml } from "../static";

const token = "a".repeat(64);
const template = `<!doctype html><html><head>
  <script>window.gtag("config", "fake");</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="https://fonts.googleapis.com/remote.css">
  <link rel="stylesheet" crossorigin href="/assets/main.css">
  <link rel="preload" as="image" href="/images/home.webp">
  <script type="module" crossorigin src="/assets/main.js"></script>
  <script type="module" src="https://third-party.invalid/sdk.js"></script>
  </head><body><div id="root"></div>
  <script defer src="/admin-dashboard-truth.js"></script>
  <script data-aq-first-visit>localStorage.setItem("intro", "1");</script>
  </body></html>`;

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://test:test@localhost:5432/test");
  vi.stubEnv("VERCEL_ENV", "production");
  mocks.query.mockReset().mockRejectedValue(new Error("Recovery must not query the database"));
  mocks.runtime.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function request(handler: typeof stableHandler, url: string, accept = "text/html", host = "www.aquavoiq.com") {
  let body = "";
  let status = 0;
  const headers: Record<string, string> = {};
  const response = {
    setHeader: vi.fn((key: string, value: string) => { headers[key.toLowerCase()] = String(value); return response; }),
    status: vi.fn((code: number) => { status = code; return response; }),
    send: vi.fn((value: unknown) => { body = String(value); return response; }),
    end: vi.fn(),
  };
  await handler({ url, headers: { host, accept } } as VercelRequest, response as unknown as VercelResponse);
  return { body, status, headers };
}

describe("private password recovery document", () => {
  it.each(["ar", "en", "ckb"] as const)("keeps only local app entry and styles for %s", (locale) => {
    const html = recovery.renderPasswordRecoveryHtml(template, locale);
    expect(html).toContain(`lang="${locale}" dir="${LOCALES[locale].dir}"`);
    expect(html).toContain('name="referrer" content="no-referrer"');
    expect(html).toContain('name="robots" content="noindex, nofollow, noarchive"');
    expect(html).toContain('src="/assets/main.js"');
    expect(html).toContain('href="/assets/main.css"');
    expect(html.match(/<script\b/g)).toHaveLength(1);
    expect(html).not.toMatch(/gtag|fonts\.googleapis|third-party|admin-dashboard|localStorage|intro|preload|preconnect|seo-root|canonical|application\/ld\+json/);
  });

  it("rejects a missing app entry instead of returning the ordinary tracked shell", () => {
    expect(() => recovery.renderPasswordRecoveryHtml('<script src="/admin-dashboard-truth.js"></script>', "ar")).toThrow("entry bundle");
  });

  it.each([
    ["/reset-password", "ar"],
    ["/en/reset-password/", "en"],
    ["/ckb/reset-password", "ckb"],
  ] as const)("serves %s through both SSR handlers without DB or token reflection", async (path, locale) => {
    expect(isKnownSitePath("/reset-password")).toBe(true);
    for (const handler of [stableHandler, semanticHandler]) {
      for (const accept of ["text/html", "text/markdown"]) {
        const page = await request(handler, `${path}?token=${token}&utm_source=private-fixture`, accept);
        expect(page.status).toBe(200);
        expect(page.headers["content-language"]).toBe(locale);
        for (const [key, value] of Object.entries(recovery.PASSWORD_RECOVERY_HEADERS)) {
          expect(page.headers[key.toLowerCase()]).toBe(value);
        }
        expect(page.body).not.toContain(token);
        expect(page.body).not.toContain("private-fixture");
        expect(page.body).not.toMatch(/googletagmanager|admin-dashboard|aq-first-visit|seo-root|iwagumi_aquascape/);
        if (accept === "text/html") expect(page.body).toContain('<div id="root"');
      }
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("keeps recovery error output and logs free of the legacy secret", async () => {
    vi.spyOn(recovery, "renderPasswordRecoveryHtml").mockImplementationOnce(() => { throw new Error(`/reset-password?token=${token}`); });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await request(stableHandler, `/reset-password?token=${token}`);
    expect(page.status).toBe(503);
    expect(page.headers["cache-control"]).toContain("no-store");
    expect(page.headers["referrer-policy"]).toBe("no-referrer");
    expect(page.body).not.toContain(token);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(token);
    expect(page.body).not.toContain("<script");
  });

  it("uses the same private shell for local server recovery routes", () => {
    const html = renderLocalFallbackHtml(template, `/en/reset-password?token=${token}`);
    expect(html).toContain('lang="en" dir="ltr"');
    expect(html).toContain('name="referrer" content="no-referrer"');
    expect(html).not.toContain(token);
    expect(html).not.toMatch(/gtag|third-party|admin-dashboard/);
  });

  it("does not claim unrelated nested or incomplete recovery paths", () => {
    for (const path of ["/products/reset-password", "/reset-password/extra", "/en/forgot-password"]) {
      expect(recovery.passwordRecoveryLocale(path)).toBeNull();
    }
  });

  it("keeps canonical redirects public for ordinary pages and private for recovery", async () => {
    const ordinary = await request(edgeHandler, "/shipping", "text/html", "aquavoiq.com");
    expect(ordinary.status).toBe(308);
    expect(ordinary.headers.location).toBe("https://www.aquavoiq.com/shipping");
    expect(ordinary.headers["cache-control"]).toBe("public, max-age=86400");
    expect(ordinary.headers["x-robots-tag"]).toBe("noindex, follow");

    const privatePage = await request(edgeHandler, `/en/reset-password?token=${token}`, "text/html", "aquavoiq.com");
    expect(privatePage.status).toBe(308);
    expect(privatePage.headers.location).toBe(`https://www.aquavoiq.com/en/reset-password?token=${token}`);
    for (const [key, value] of Object.entries(recovery.PASSWORD_RECOVERY_HEADERS)) {
      expect(privatePage.headers[key.toLowerCase()]).toBe(value);
    }
    expect(mocks.runtime).not.toHaveBeenCalled();
  });

  it("attaches no last-modified claim to any page, and no-store to recovery", async () => {
    // Every public page used to claim one fixed date in August for good.
    const ordinary = await request(edgeHandler, "/shipping");
    expect(ordinary.headers["last-modified"]).toBeUndefined();
    const privatePage = await request(edgeHandler, "/reset-password");
    expect(privatePage.headers["last-modified"]).toBeUndefined();
    expect(privatePage.headers["cache-control"]).toContain("no-store");
    expect(mocks.runtime).toHaveBeenCalledTimes(2);
  });

  it("applies recovery-specific edge headers after the broad storefront policy", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const broadIndex = config.headers.findIndex((rule) => rule.source === "/((?!oauth).*)");
    for (const locale of ["ar", "en", "ckb"] as const satisfies readonly Locale[]) {
      const path = `${LOCALES[locale].urlPrefix}/reset-password`;
      const specificIndex = config.headers.findIndex((rule) => rule.source === path);
      expect(specificIndex).toBeGreaterThan(broadIndex);
      const headers = Object.fromEntries(config.headers[specificIndex].headers.map(({ key, value }) => [key, value]));
      expect(headers).toEqual(recovery.PASSWORD_RECOVERY_HEADERS);
    }
  });
});
