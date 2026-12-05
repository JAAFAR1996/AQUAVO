-- READ-ONLY verification. Supply the same privately reviewed JSON manifest on
-- this database connection. Save results privately; they contain inventory data.
-- No data is updated, no provider endpoint is called, and no message is sent.
BEGIN READ ONLY;
SET LOCAL search_path = public, pg_catalog;

WITH input AS (
  SELECT NULLIF(current_setting('aquavo.legacy_variant_stock_manifest', true), '')::jsonb AS manifest
), reviewed AS (
  SELECT item.*
    FROM input, jsonb_to_recordset(input.manifest->'products') AS item(
      product_id text, expected_product_stock integer,
      expected_legacy_stock integer, expected_variants_md5 text
    )
)
SELECT (SELECT manifest IS NOT NULL FROM input) AS private_manifest_present,
       (SELECT count(*) FROM reviewed) AS reviewed_product_count,
       (SELECT count(*) FROM inventory_locations
         WHERE code='MAIN' AND is_active=true) AS active_main_location_count,
       EXISTS (
         SELECT 1 FROM inventory_locations l, input
          WHERE l.id=input.manifest->>'canonical_location_id'
            AND l.code='MAIN' AND l.is_active=true
       ) AS reviewed_main_location_matches,
       to_regprocedure('public.sync_variant_stock_to_legacy_inventory()') IS NOT NULL
         AS stock_only_function_present,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.products'::regclass
            AND tgname='products_sync_variant_stock_legacy_mirror' AND tgenabled='O'
       ) AS stock_only_trigger_enabled,
       (SELECT value FROM settings WHERE key='inventory_ledger_mode') AS inventory_ledger_mode;

WITH input AS (
  SELECT NULLIF(current_setting('aquavo.legacy_variant_stock_manifest', true), '')::jsonb AS manifest
), reviewed AS (
  SELECT item.*
    FROM input, jsonb_to_recordset(input.manifest->'products') AS item(
      product_id text, expected_product_stock integer,
      expected_legacy_stock integer, expected_variants_md5 text
    )
)
SELECT reviewed.product_id,
       reviewed.expected_product_stock, reviewed.expected_legacy_stock,
       p.stock AS product_stock, i.quantity_in_stock AS legacy_quantity,
       totals.active_variant_stock, totals.canonical_main_stock,
       totals.active_variant_count, totals.canonical_variant_mismatch_count,
       md5(p.variants::text)=reviewed.expected_variants_md5 AS variants_snapshot_matches,
       p.stock=reviewed.expected_product_stock
         AND i.quantity_in_stock IN (reviewed.expected_legacy_stock, reviewed.expected_product_stock)
         AND md5(p.variants::text)=reviewed.expected_variants_md5 AS reviewed_state_matches,
       p.stock=totals.active_variant_stock
         AND p.stock=totals.canonical_main_stock
         AND p.stock=i.quantity_in_stock
         AND totals.canonical_variant_mismatch_count=0 AS stock_projection_converged,
       md5(to_jsonb(p)::text) AS product_row_fingerprint,
       md5((to_jsonb(i)-'quantity_in_stock'-'updated_at')::text) AS preserved_mirror_fields_fingerprint,
       reconciliation.row_fingerprint AS reconciliation_fingerprint,
       reconciliation.pending_count,
       movement.row_count AS inventory_movement_count,
       movement.row_fingerprint AS inventory_movement_fingerprint
  FROM reviewed
  LEFT JOIN products p ON p.id=reviewed.product_id
  LEFT JOIN inventory i ON i.id='PROD-'||reviewed.product_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum((v->>'stock')::bigint),0) AS active_variant_stock,
           COALESCE(sum(balance.quantity),0) AS canonical_main_stock,
           count(*) AS active_variant_count,
           count(*) FILTER(WHERE (v->>'stock')::bigint IS DISTINCT FROM balance.quantity)
             AS canonical_variant_mismatch_count
      FROM jsonb_array_elements(p.variants) v
      CROSS JOIN LATERAL (
        SELECT COALESCE(sum(m.quantity_delta),0) AS quantity
          FROM inventory_movements m, input
         WHERE m.product_id=p.id AND m.variant_id=v->>'id'
           AND m.location_id=input.manifest->>'canonical_location_id'
      ) balance
     WHERE NOT COALESCE((v->>'isArchived')::boolean,false)
  ) totals ON true
  LEFT JOIN LATERAL (
    SELECT md5(COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.variant_id),'[]'::jsonb)::text) AS row_fingerprint,
           count(*) FILTER(WHERE r.reconciliation_status='pending') AS pending_count
      FROM product_variant_reconciliation r WHERE r.product_id=p.id
  ) reconciliation ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS row_count,
           md5(COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.id),'[]'::jsonb)::text) AS row_fingerprint
      FROM inventory_movements m WHERE m.product_id=p.id
  ) movement ON true
 ORDER BY reviewed.product_id;

-- Keep raw absent ledger balances and unapproved quantities visible as NULL.
-- COALESCE is used for quantity projection only; it never grants an approval.
WITH input AS (
  SELECT NULLIF(current_setting('aquavo.legacy_variant_stock_manifest', true), '')::jsonb AS manifest
), reviewed AS (
  SELECT item.*
    FROM input, jsonb_to_recordset(input.manifest->'products') AS item(
      product_id text, expected_product_stock integer,
      expected_legacy_stock integer, expected_variants_md5 text
    )
)
SELECT p.id AS product_id,v->>'id' AS variant_id,(v->>'stock')::integer AS product_variant_stock,
       ledger.raw_quantity AS raw_main_ledger_quantity,
       COALESCE(ledger.raw_quantity,0) AS projected_main_quantity,
       r.observed_stock,r.approved_canonical_stock,r.reconciliation_status,r.is_active
  FROM reviewed JOIN products p ON p.id=reviewed.product_id
  CROSS JOIN LATERAL jsonb_array_elements(p.variants) v
  LEFT JOIN product_variant_reconciliation r
    ON r.product_id=p.id AND r.variant_id=v->>'id'
  LEFT JOIN LATERAL (
    SELECT sum(m.quantity_delta) AS raw_quantity
      FROM inventory_movements m,input
     WHERE m.product_id=p.id AND m.variant_id=v->>'id'
       AND m.location_id=input.manifest->>'canonical_location_id'
  ) ledger ON true
 WHERE NOT COALESCE((v->>'isArchived')::boolean,false)
 ORDER BY p.id,v->>'id';

-- Review the complete enabled trigger set and compare existing definitions with
-- the reviewed public schema snapshot, before and after the operation.
SELECT c.relname AS table_name,t.tgname AS trigger_name,t.tgenabled,
       pg_get_triggerdef(t.oid) AS definition
  FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname IN ('products','inventory') AND NOT t.tgisinternal
 ORDER BY c.relname,t.tgname;
COMMIT;
