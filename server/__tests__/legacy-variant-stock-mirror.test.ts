import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const operations = resolve("docs/operations/sql/2026-12-01-variant-stock-mirror");
const applySql = readFileSync(resolve(operations, "apply.sql"), "utf8");
const rollbackSql = readFileSync(resolve(operations, "rollback.sql"), "utf8");
const verifySql = readFileSync(resolve(operations, "verify.sql"), "utf8");
const fixture = readFileSync(resolve("server/__tests__/fixtures/legacy-variant-stock-live.sql"), "utf8");
const [schemaAndFunctions, triggers] = fixture.split("-- BEGIN LIVE TRIGGERS");
const TARGET = "synthetic-variant-product";
const PLACEHOLDER = "synthetic-pending-product";
const UNRELATED = "synthetic-unreviewed-product";
const MAIN = "synthetic-main-location";
let pg: PGlite;

type ManifestItem = {
  product_id: string;
  expected_product_stock: number;
  expected_legacy_stock: number;
  expected_variants_md5: string;
};
type Manifest = { canonical_location_id: string; products: ManifestItem[] };

beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
});

beforeEach(async () => {
  // Each test starts before trigger installation so synthetic historical mirror
  // values can be seeded without ever disabling or bypassing the live guards.
  await pg.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pg.exec(schemaAndFunctions);
  await pg.exec(`
    INSERT INTO settings VALUES ('inventory_ledger_mode','enforce');
    INSERT INTO inventory_locations(id,code,is_active) VALUES ('${MAIN}','MAIN',true);
    INSERT INTO products(id,name,price,stock,has_variants,variants,
      low_stock_threshold,cost_price,cost_price_resolution,updated_at) VALUES
      ('${TARGET}','Synthetic variant item',55500,5,true,
       '[{"id":"standard","price":55500,"stock":2},
         {"id":"other","price":60000,"stock":3},
         {"id":"archived","price":100,"stock":7,"isArchived":true}]',
       2,NULL,'unresolved','2000-01-01'),
      ('${PLACEHOLDER}','Synthetic pending item',70000,0,true,
       '[{"id":"pending","price":null,"stock":0,"priceStatus":"pending","availabilityStatus":"coming_soon"}]',
       4,NULL,'unresolved','2000-01-01'),
      ('${UNRELATED}','Synthetic excluded item',90000,2,true,
       '[{"id":"standard","price":90000,"stock":2}]',
       1,12000,'known','2000-01-01');
    INSERT INTO inventory(id,product_id,product_name,sku,quantity_in_stock,
      reorder_threshold,landed_cost_per_unit,selling_price,total_units_sold,
      profit_margin_percent,engagement_score,is_active,updated_at) VALUES
      ('PROD-${TARGET}',101,'Historical mirror name','HISTORICAL-A',5,
       9,NULL,12345,8,NULL,0.5,true,'2000-01-01'),
      ('PROD-${PLACEHOLDER}',102,'Historical pending mirror','HISTORICAL-B',2,
       7,4567,8765,3,12.5,0.8,false,'2000-01-01'),
      ('PROD-${UNRELATED}',103,'Unreviewed stale mirror','HISTORICAL-C',9,
       6,12000,90000,1,86.6,0.1,true,'2000-01-01');
    INSERT INTO inventory_movements(id,product_id,variant_id,location_id,
      quantity_delta,movement_type,source_type,idempotency_key) VALUES
      ('opening-standard','${TARGET}','standard','${MAIN}',2,'opening','opening','opening-standard'),
      ('opening-other','${TARGET}','other','${MAIN}',3,'opening','opening','opening-other'),
      ('opening-archived','${TARGET}','archived','${MAIN}',7,'opening','opening','opening-archived'),
      ('opening-unreviewed','${UNRELATED}','standard','${MAIN}',2,'opening','opening','opening-unreviewed');
    INSERT INTO product_variant_reconciliation(product_id,variant_id,
      observed_stock,approved_canonical_stock,reconciliation_status,is_active,updated_at) VALUES
      ('${TARGET}','standard',2,2,'approved',true,'2000-01-01'),
      ('${TARGET}','other',3,3,'approved',true,'2000-01-01'),
      ('${TARGET}','archived',7,7,'approved',false,'2000-01-01'),
      ('${PLACEHOLDER}','pending',0,NULL,'pending',true,'2000-01-01');
    INSERT INTO payment_events VALUES
      ('synthetic-capture','synthetic-paid-order','capture','confirmed',60500,'IQD','{"synthetic":true}');
  `);
  await pg.exec(triggers);
  await pg.query("SELECT set_config('aquavo.legacy_variant_stock_manifest','',false)");
  await sale("first-sale");
});

afterAll(async () => { await pg?.close(); });

async function sale(id: string) {
  await pg.query(`
    INSERT INTO inventory_movements(id,product_id,variant_id,location_id,
      quantity_delta,movement_type,source_type,source_id,idempotency_key,metadata)
    VALUES($1,$2,'standard',$3,-1,'sale','order_line','synthetic-paid-order',$1,
      '{"order_id":"synthetic-paid-order"}')`, [id, TARGET, MAIN]);
}

async function snapshot(table: string): Promise<unknown[]> {
  const allowed = ["products", "inventory", "inventory_movements", "payment_events", "product_variant_reconciliation"];
  if (!allowed.includes(table)) throw new Error("Unexpected fixture table");
  return (await pg.query(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`)).rows;
}

async function quantities() {
  return (await pg.query<{ stock: number; legacy: number; standard: number; sales: number }>(`
    SELECT p.stock,i.quantity_in_stock AS legacy,
      (SELECT (v->>'stock')::int FROM jsonb_array_elements(p.variants) v WHERE v->>'id'='standard') AS standard,
      (SELECT count(*)::int FROM inventory_movements WHERE product_id=p.id AND movement_type='sale') AS sales
    FROM products p JOIN inventory i ON i.id='PROD-'||p.id WHERE p.id=$1`, [TARGET])).rows[0];
}

async function manifest(): Promise<Manifest> {
  const products = (await pg.query<ManifestItem>(`
    SELECT p.id AS product_id,p.stock AS expected_product_stock,
      i.quantity_in_stock AS expected_legacy_stock,md5(p.variants::text) AS expected_variants_md5
    FROM products p JOIN inventory i ON i.id='PROD-'||p.id
    WHERE p.id IN ($1,$2) ORDER BY p.id`, [TARGET, PLACEHOLDER])).rows;
  return { canonical_location_id: MAIN, products };
}

async function apply(reviewed: Manifest | null = null) {
  if (reviewed) {
    await pg.query("SELECT set_config('aquavo.legacy_variant_stock_manifest',$1,false)", [JSON.stringify(reviewed)]);
  }
  try { return await pg.exec(applySql); }
  catch (error) { await pg.exec("ROLLBACK"); throw error; }
}

async function newObjects() {
  return (await pg.query<{ function_exists: boolean; trigger_exists: boolean }>(`
    SELECT to_regprocedure('public.sync_variant_stock_to_legacy_inventory()') IS NOT NULL AS function_exists,
      EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.products'::regclass
        AND tgname='products_sync_variant_stock_legacy_mirror') AS trigger_exists`)).rows[0];
}

describe("manual variant stock mirror repair using the installed PostgreSQL triggers", () => {
  it("reproduces the old defect through a real sale projection", async () => {
    expect(await quantities()).toEqual({ stock: 4, legacy: 5, standard: 1, sales: 1 });
    expect(await newObjects()).toEqual({ function_exists: false, trigger_exists: false });
  });

  it("changes only reviewed mirror quantity/timestamp and preserves financial NULLs and pending placeholders", async () => {
    const unchangedTables = ["products", "inventory_movements", "payment_events", "product_variant_reconciliation"];
    const before = await Promise.all(unchangedTables.map(snapshot));
    const mirrorBefore = (await pg.query<{ row: Record<string, unknown> }>(
      "SELECT to_jsonb(i) AS row FROM inventory i ORDER BY id")).rows.map(x => x.row);
    await apply(await manifest());
    expect(await Promise.all(unchangedTables.map(snapshot))).toEqual(before);
    expect(await quantities()).toEqual({ stock: 4, legacy: 4, standard: 1, sales: 1 });
    const mirrorAfter = (await pg.query<{ row: Record<string, unknown> }>(
      "SELECT to_jsonb(i) AS row FROM inventory i ORDER BY id")).rows.map(x => x.row);
    for (let index = 0; index < mirrorBefore.length; index += 1) {
      const { quantity_in_stock: oldQuantity, updated_at: oldTime, ...oldFields } = mirrorBefore[index];
      const { quantity_in_stock: newQuantity, updated_at: newTime, ...newFields } = mirrorAfter[index];
      expect(newFields).toEqual(oldFields);
      if (oldFields.id === `PROD-${UNRELATED}`) {
        expect(newQuantity).toBe(oldQuantity);
        expect(newTime).toBe(oldTime);
      }
    }
    expect((await pg.query("SELECT approved_canonical_stock,reconciliation_status FROM product_variant_reconciliation WHERE product_id=$1", [PLACEHOLDER])).rows)
      .toEqual([{ approved_canonical_stock: null, reconciliation_status: "pending" }]);
    expect(await newObjects()).toEqual({ function_exists: true, trigger_exists: true });
  });

  it("is idempotent and does not refresh timestamps or emit another sale/capture", async () => {
    const reviewed = await manifest();
    await apply(reviewed);
    const tables = ["products", "inventory", "inventory_movements", "payment_events", "product_variant_reconciliation"];
    const afterFirst = await Promise.all(tables.map(snapshot));
    await apply(reviewed);
    expect(await Promise.all(tables.map(snapshot))).toEqual(afterFirst);
    expect((await quantities()).sales).toBe(1);
  });

  it("projects a subsequent legitimate sale to the mirror exactly once without recursion or cost changes", async () => {
    await apply(await manifest());
    const costsBefore = (await pg.query("SELECT to_jsonb(i)-'quantity_in_stock'-'updated_at' AS fields FROM inventory i ORDER BY id")).rows;
    const capturesBefore = await snapshot("payment_events");
    await sale("second-sale");
    expect(await quantities()).toEqual({ stock: 3, legacy: 3, standard: 0, sales: 2 });
    expect((await pg.query("SELECT to_jsonb(i)-'quantity_in_stock'-'updated_at' AS fields FROM inventory i ORDER BY id")).rows).toEqual(costsBefore);
    expect(await snapshot("payment_events")).toEqual(capturesBefore);
  });

  it("keeps the existing direct legacy and canonical inventory write guards active", async () => {
    await apply(await manifest());
    await expect(pg.query("UPDATE inventory SET quantity_in_stock=999 WHERE id=$1", [`PROD-${TARGET}`]))
      .rejects.toThrow("LEGACY_INVENTORY_DIRECT_WRITE_BLOCKED");
    await expect(pg.query("UPDATE products SET stock=999 WHERE id=$1", [TARGET]))
      .rejects.toThrow("DIRECT_INVENTORY_WRITE_BLOCKED");
    expect(await quantities()).toEqual({ stock: 4, legacy: 4, standard: 1, sales: 1 });
  });

  it("rejects missing private input atomically", async () => {
    await expect(apply()).rejects.toThrow("LEGACY_MIRROR_MANIFEST");
    expect(await newObjects()).toEqual({ function_exists: false, trigger_exists: false });
    expect((await quantities()).legacy).toBe(5);
  });

  it.each(["stock", "legacy", "snapshot", "location"])("aborts atomically if the reviewed %s differs", async (kind) => {
    const reviewed = await manifest();
    const target = reviewed.products.find(x => x.product_id === TARGET)!;
    if (kind === "stock") target.expected_product_stock += 1;
    if (kind === "legacy") target.expected_legacy_stock += 1;
    if (kind === "snapshot") target.expected_variants_md5 = "0".repeat(32);
    if (kind === "location") reviewed.canonical_location_id = "other-synthetic-location";
    const before = await snapshot("inventory");
    await expect(apply(reviewed)).rejects.toThrow("LEGACY_MIRROR_REPAIR");
    expect(await snapshot("inventory")).toEqual(before);
    expect(await newObjects()).toEqual({ function_exists: false, trigger_exists: false });
  });

  it("refuses an unreviewed same-name inventory trigger instead of overlooking it", async () => {
    await pg.exec(`CREATE TRIGGER products_sync_variant_stock_legacy_mirror
      BEFORE UPDATE ON inventory FOR EACH ROW EXECUTE FUNCTION reject_direct_legacy_inventory_write()`);
    await expect(apply(await manifest())).rejects.toThrow("reviewed trigger set changed");
    expect((await quantities()).legacy).toBe(5);
    expect((await newObjects()).function_exists).toBe(false);
  });

  it("rejects a matching product snapshot when the underlying canonical ledger disagrees", async () => {
    await pg.exec(`INSERT INTO products(id,name,price,stock,has_variants,variants,cost_price_resolution)
      VALUES ('synthetic-unledgered','Synthetic inconsistent item',100,1,true,
        '[{"id":"standard","price":100,"stock":1}]','unresolved')`);
    const products = (await pg.query<ManifestItem>(`SELECT id AS product_id,stock AS expected_product_stock,
      stock AS expected_legacy_stock,md5(variants::text) AS expected_variants_md5
      FROM products WHERE id='synthetic-unledgered'`)).rows;
    await expect(apply({ canonical_location_id: MAIN, products })).rejects.toThrow("canonical variant stock differs");
    expect(await newObjects()).toEqual({ function_exists: false, trigger_exists: false });
  });

  it("runs verification read-only and reports pending NULL approvals without changing them", async () => {
    await apply(await manifest());
    const before = await Promise.all(["products", "inventory", "inventory_movements", "payment_events", "product_variant_reconciliation"].map(snapshot));
    const result = await pg.exec(verifySql);
    const rows = result.flatMap(x => x.rows);
    expect(rows).toContainEqual(expect.objectContaining({ product_id: TARGET, stock_projection_converged: true }));
    expect(rows).toContainEqual(expect.objectContaining({ product_id: PLACEHOLDER, variant_id: "pending",
      raw_main_ledger_quantity: null, approved_canonical_stock: null, reconciliation_status: "pending" }));
    expect(await Promise.all(["products", "inventory", "inventory_movements", "payment_events", "product_variant_reconciliation"].map(snapshot))).toEqual(before);
  });

  it("rolls back only its own objects, leaving corrected stock, movements, payments and existing guards intact", async () => {
    const beforeFunctions = (await pg.query("SELECT proname,md5(pg_get_functiondef(oid)) AS hash FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY proname")).rows;
    await apply(await manifest());
    const tables = ["products", "inventory", "inventory_movements", "payment_events", "product_variant_reconciliation"];
    const beforeRollback = await Promise.all(tables.map(snapshot));
    await pg.exec(rollbackSql);
    await pg.exec(rollbackSql);
    expect(await Promise.all(tables.map(snapshot))).toEqual(beforeRollback);
    expect(await newObjects()).toEqual({ function_exists: false, trigger_exists: false });
    expect((await pg.query("SELECT proname,md5(pg_get_functiondef(oid)) AS hash FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY proname")).rows).toEqual(beforeFunctions);
    await expect(pg.query("UPDATE inventory SET quantity_in_stock=999 WHERE id=$1", [`PROD-${TARGET}`]))
      .rejects.toThrow("LEGACY_INVENTORY_DIRECT_WRITE_BLOCKED");
  });
});
