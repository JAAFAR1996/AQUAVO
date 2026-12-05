import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { AnalyticsTracker } from "../services/analytics-tracker.js";
import { RecommendationEngine } from "../services/recommendation-engine.js";

const fixture = vi.hoisted(() => ({ db: null as PgliteDatabase | null }));
vi.mock("../db.js", () => ({ getDb: () => fixture.db }));

const pg = new PGlite();
let engine: RecommendationEngine;
beforeAll(async () => {
  fixture.db = drizzle(pg);
  await pg.exec(`CREATE TABLE product_interactions (
    id text PRIMARY KEY DEFAULT gen_random_uuid(), user_id text, session_id text,
    product_id text NOT NULL, interaction_type text NOT NULL, duration integer,
    scroll_depth integer, metadata jsonb, created_at timestamp DEFAULT now() NOT NULL)`);
  const tracker = new AnalyticsTracker();
  engine = new RecommendationEngine();
  const purchases = [
    ["order-1", "filter", "sponge", "hose", "one-order-only", "one-order-only"],
    ["order-2", "filter", "sponge", "hose"],
    ["order-3", "filter", "sponge"],
    ["unrelated-1", "unrelated"],
    ["unrelated-2", "unrelated"],
  ];
  for (const [orderId, ...products] of purchases) {
    for (const productId of products) {
      await tracker.trackPurchase({ sessionId: "guest", orderId, productId, price: 1000, quantity: 1 });
    }
  }
  await pg.exec(`INSERT INTO product_interactions (product_id, interaction_type, metadata) VALUES
    ('view-only', 'view', '{"orderId":"order-1"}'), ('view-only', 'view', '{"orderId":"order-2"}')`);
  await pg.exec(`INSERT INTO product_interactions (product_id, interaction_type, metadata)
    SELECT product_id, 'purchase', metadata FROM (VALUES ('filter'), ('invalid-id')) p(product_id)
    CROSS JOIN (VALUES ('{}'::jsonb), ('{"orderId":""}'), ('{"orderId":"  "}'),
                       ('{"orderId":7}'), ('{"orderId":8}'), ('{"orderId":null}')) m(metadata)`);
});
afterAll(() => pg.close());

it("ranks companions from at least two distinct shared orders and respects the limit", async () => {
  expect(await engine.getFrequentlyBoughtTogether("filter")).toEqual(["sponge", "hose"]);
  expect(await engine.getFrequentlyBoughtTogether("filter", 1)).toEqual(["sponge"]);
});

it("has no recommendations when there are no shared purchases", async () => {
  expect(await engine.getFrequentlyBoughtTogether("unrelated")).toEqual([]);
  expect(await engine.getFrequentlyBoughtTogether("unknown")).toEqual([]);
});

it("ignores anonymous historical events and malformed order identifiers", async () => {
  expect(await engine.getFrequentlyBoughtTogether("invalid-id")).toEqual([]);
});
