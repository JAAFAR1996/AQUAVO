import { PGlite } from "@electric-sql/pglite";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";
import { products } from "../../shared/schema.js";
import { getDb } from "../db.js";
import { ProductStorage } from "../storage/product-storage.js";

vi.mock("../db.js", () => ({ getDb: vi.fn(), db: null }));

it("ranks purchasable options before the page limit and keeps unavailable products reachable", async () => {
  const pg = new PGlite();
  try {
    const columns = Object.values(getTableColumns(products))
      .map(column => `"${column.name}" ${column.getSQLType()}`);
    await pg.exec(`CREATE TABLE products (${columns.join(", ")}, is_storefront_visible boolean DEFAULT true)`);
    const fixtures = [
      ["no-price", 3, 0, false, []],
      ["sold", 0, 10, false, []],
      ["archived", 3, 5, true, [{ stock: 3, price: 5, isArchived: true }]],
      ["incoming", 3, 4, true, [{ stock: 3, price: 4, availabilityStatus: "coming_soon" }]],
      ["pending", 3, 3, true, [{ stock: 3, price: 3, priceStatus: "pending" }]],
      ["split", 3, 2, true, [{ stock: 3, price: 0 }, { stock: 0, price: 2 }]],
      ["active-option", 0, 50, true, [{ stock: "2", price: "50" }]],
      ["simple", 1, 60, false, [{ stock: 0, price: 0 }]],
    ] as const;
    for (const [id, stock, price, hasVariants, options] of fixtures) {
      await pg.query("INSERT INTO products(id, stock, price, has_variants, variants) VALUES($1,$2,$3,$4,$5)", [
        id, stock, price, hasVariants, JSON.stringify(options),
      ]);
    }
    await pg.exec("INSERT INTO products(id, stock, price, is_storefront_visible) VALUES('hidden',1,1,false)");
    vi.mocked(getDb).mockReturnValue(drizzle(pg) as unknown as NonNullable<ReturnType<typeof getDb>>);
    const storage = new ProductStorage();
    const sort = { storefrontOnly: true, sortBy: "price", sortOrder: "asc" } as const;
    const first = await storage.getProducts({ ...sort, limit: 2 });
    const rest = await storage.getProducts({ ...sort, offset: 2 });
    expect(first.map(p => p.id)).toEqual(["active-option", "simple"]);
    expect((await storage.getProducts()).some(p => p.id === "hidden")).toBe(true);
    expect(await storage.getProductsByIds(["hidden"], { storefrontOnly: true })).toEqual([]);
    expect(rest.map(p => p.id)).toEqual(["no-price", "split", "pending", "incoming", "archived", "sold"]);
  } finally {
    await pg.close();
  }
});
