import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import express, { Router } from "express";
import { get } from "node:http";
import type { AddressInfo } from "node:net";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");
const state = vi.hoisted(() => ({ reads: 0, fail: false, rows: [] as { productId: string; embedding: unknown }[] }));

vi.mock("../db.js", () => ({
  getDb: () => ({
    select: () => ({ from: () => ({ where: async () => {
      state.reads += 1;
      if (state.fail) throw new Error("database is away");
      return state.rows;
    } }) }),
  }),
}));
vi.mock("../services/gemini-client.js", () => ({
  geminiClient: { executeWithFallback: vi.fn(async () => { throw new Error("must not be called for a visitor"); }) },
}));

import { EmbeddingGenerator } from "../services/embedding-generator.js";
import { geminiClient } from "../services/gemini-client.js";
import { lazyRouter } from "../utils/lazy-router.js";

describe("similar products", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.reads = 0;
    state.fail = false;
    state.rows = [
      { productId: "a", embedding: JSON.stringify([1, 0]) },
      { productId: "near", embedding: [0.9, 0.1] },
      { productId: "far", embedding: [0, 1] },
    ];
  });

  it("reads the vectors once for many visitors, including visitors who arrive together", async () => {
    const generator = new EmbeddingGenerator();
    const [first] = await Promise.all([generator.findSimilarByEmbedding("a", 5), generator.findSimilarByEmbedding("far", 5)]);
    await generator.findSimilarByEmbedding("near", 5);
    expect(first.map((row) => row.productId)).toEqual(["near", "far"]);
    expect(state.reads).toBe(1);
  });

  it("does not make a visitor wait for the AI service when a product has no vector yet", async () => {
    expect(await new EmbeddingGenerator().findSimilarByEmbedding("new-product", 5)).toEqual([]);
    expect(geminiClient.executeWithFallback).not.toHaveBeenCalled();
  });

  it("does not remember a failed read", async () => {
    const generator = new EmbeddingGenerator();
    state.fail = true;
    expect(await generator.findSimilarByEmbedding("a", 5)).toEqual([]);
    state.fail = false;
    expect(await generator.findSimilarByEmbedding("a", 5)).toHaveLength(2);
  });
});

const request = (url: string) => new Promise<{ status: number; body: string }>((done, fail) => {
  get(url, (res) => {
    let body = "";
    res.on("data", (chunk) => { body += chunk; }).on("end", () => done({ status: res.statusCode ?? 0, body }));
  }).on("error", fail);
});

describe("a router loaded on first use", () => {
  it("answers, loads once, and tries again after a failed load", async () => {
    const router = Router();
    router.get("/", (_req, res) => { res.json({ ok: true }); });
    const load = vi.fn<() => Promise<Router>>().mockRejectedValueOnce(new Error("disk")).mockResolvedValue(router);
    const app = express();
    app.use("/x", lazyRouter(load));
    app.use((_e: unknown, _q: express.Request, res: express.Response, _n: express.NextFunction) => { res.status(500).end(); });
    const server = app.listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    try {
      expect((await request(url)).status).toBe(500);
      expect(await request(url)).toEqual({ status: 200, body: '{"ok":true}' });
      expect((await request(url)).status).toBe(200);
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      server.close();
    }
  });
});

describe("what the server reads before it can answer the first visitor", () => {
  it("does not include libraries no shopper request needs", async () => {
    const { metafile } = await build({
      entryPoints: ["api/index.ts"], bundle: true, splitting: true, packages: "external", platform: "node",
      format: "esm", outdir: "unused", write: false, metafile: true, logLevel: "silent",
    });
    const outputs = metafile.outputs;
    const start = Object.keys(outputs).find((name) => outputs[name].entryPoint === "api/index.ts")!;
    const seen = new Set<string>();
    const external = new Set<string>();
    const walk = (name: string): void => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const item of outputs[name].imports) {
        if (item.kind !== "import-statement") continue;
        if (item.external) external.add(item.path); else walk(item.path);
      }
    };
    walk(start);
    expect(external.has("express")).toBe(true);
    for (const heavy of ["@sentry/node", "openai", "cloudinary"]) expect(external.has(heavy), heavy).toBe(false);
    expect([...external].filter((name) => name.startsWith("@modelcontextprotocol/"))).toEqual([]);
  }, 60_000);

  it("runs beside the database and opens one connection per product page", () => {
    // The Neon project is in AWS us-east-1; Vercel calls that place iad1. From Frankfurt every question
    // crossed the Atlantic and back. If the database moves, move this with it.
    const config = JSON.parse(read("vercel.json"));
    expect(config.regions).toEqual(["iad1"]);
    // The page shell asks the database nothing, so it stays near the visitor.
    expect(config.functions["api/ssr-meta.ts"].regions).toEqual(["fra1"]);
    for (const file of ["api/product-ssr.ts", "api/blog-ssr.ts", "api/ssr-meta.ts"]) expect(read(file)).not.toContain("new Pool(");
  });
});
