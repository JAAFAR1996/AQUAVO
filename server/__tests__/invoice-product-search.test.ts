import { PGlite } from "@electric-sql/pglite";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";
import { products } from "../../shared/schema.js";
import { getDb } from "../db.js";
import { ProductStorage } from "../storage/product-storage.js";

vi.mock("../db.js", () => ({ getDb: vi.fn(), db: null }));

it("ranks invoice names before the limit without changing the storefront sort", async () => {
  const pg = new PGlite();
  try {
    const columns = Object.values(getTableColumns(products))
      .map(column => `"${column.name}" ${column.getSQLType()}`);
    await pg.exec(`
      CREATE TABLE products (${columns.join(", ")});
      CREATE TABLE content_translations (entity_type text, entity_id text, locale text, data jsonb);
      INSERT INTO products (id, name, description, stock, price, created_at)
      SELECT 'stone-' || n, 'حجر ' || n, 'تربة أكواسكيب / Aqua Soil', 5, 10, '2026-12-01'
      FROM generate_series(1, 20) n;
      INSERT INTO products (id, name, stock, price, created_at) VALUES
        ('soil', 'تربة أكواسكيب للنباتات المائية', 2, 10, '2026-03-01'),
        ('contains', 'عبوة تربة أكواسكيب', 2, 10, '2026-04-01'),
        ('exact', 'تربة أكواسكيب', 0, 10, '2026-02-01'),
        ('literal', '50% تربة', 1, 10, '2026-03-01'),
        ('wild', '500 تربة', 1, 10, '2026-04-01');
      INSERT INTO content_translations VALUES
        ('product', 'soil', 'en', '{"name":"Aqua Soil"}'),
        ('product', 'soil', 'ckb', '{"name":"خاکی ئەکواریۆم"}');
    `);
    vi.mocked(getDb).mockReturnValue(drizzle(pg) as unknown as NonNullable<ReturnType<typeof getDb>>);
    const storage = new ProductStorage();
    const lookup = (search: string) => storage.getProducts({ search, searchAllLocales: true, limit: 15 });

    const results = await lookup("تربة أكواسكيب");
    expect(results).toHaveLength(15);
    expect(results.slice(0, 3).map(p => p.id)).toEqual(["exact", "soil", "contains"]);
    expect(results[0].stock).toBe(0);
    expect((await lookup("تربة أكواسكيب للنباتات المائية"))[0].id).toBe("soil");
    expect((await lookup("تربة اكواسكيب")).slice(0, 3).map(p => p.id)).toEqual(["exact", "soil", "contains"]);
    expect((await lookup("اكواسكيب للنباتات"))[0].id).toBe("soil");
    expect((await lookup("aqua soil"))[0].name).toBe("تربة أكواسكيب للنباتات المائية");
    expect((await lookup("خاکی"))[0].id).toBe("soil");
    expect((await lookup("50%")).map(p => p.id)).toEqual(["literal"]);
    const listing = await storage.getProducts({ search: "تربة أكواسكيب", limit: 1 });
    expect(listing[0].id).toMatch(/^stone-/);
  } finally {
    await pg.close();
  }
}, 20_000);
