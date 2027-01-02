import type { VercelRequest, VercelResponse } from "@vercel/node";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import crawlerHandler from "../../api/_ssr-preview-source";

/**
 * /designs exists to be sent in a chat. WhatsApp builds the card from the crawler
 * response, so the title and picture have to be there, and the page has to stay out
 * of search because its photos are other designers' work.
 */
async function preview(path: string) {
  let html = "";
  let status = 200;
  const headers: Record<string, string> = {};
  const response = {
    setHeader: vi.fn((name: string, value: string) => {
      headers[name.toLowerCase()] = String(value);
    }),
    status: vi.fn((code: number) => {
      status = code;
      return response;
    }),
    send: vi.fn((value: unknown) => {
      html = String(value);
      return response;
    }),
    end: vi.fn(() => response),
  };
  const req = {
    url: path,
    headers: { accept: "text/html", host: "www.aquavoiq.com", "user-agent": "WhatsApp/2.24.6.77 A" },
  } as unknown as VercelRequest;
  await (crawlerHandler as (q: VercelRequest, r: VercelResponse) => Promise<void>)(req, response as unknown as VercelResponse);
  return { html, status, headers };
}

describe("/designs link preview", () => {
  it.each(["/designs", "/designs?p=g165-b50"])("gives WhatsApp a title and a picture for %s", async (path) => {
    const { html, status } = await preview(path);
    expect(status).toBe(200);
    expect(html).toMatch(/<meta[^>]*property="og:title"[^>]*content="[^"]*اختار شكل حوضك/);
    expect(html).toMatch(/<meta[^>]*property="og:image"[^>]*content="https:\/\/www\.aquavoiq\.com\/images\/designs\/og\.jpg"/);
    expect(existsSync(resolve("client/public/images/designs/og.jpg"))).toBe(true);
  });

  it("keeps the page out of search", async () => {
    const { html, headers } = await preview("/designs");
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(html).toMatch(/<meta[^>]*name="robots"[^>]*content="noindex/);
  });
});
