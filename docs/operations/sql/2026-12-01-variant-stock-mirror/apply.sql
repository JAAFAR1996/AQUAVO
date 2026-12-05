-- MANUAL PREPARATION ONLY. Requires explicit approval for production execution.
-- Installs one stock-only compatibility trigger and repairs only the audited
-- private input manifest. It never writes an inventory movement, payment, price, or cost.
-- Required private session input: aquavo.legacy_variant_stock_manifest (JSON).
-- Supply it as a bound parameter on the SAME database connection before running
-- this file; never paste private manifest data into source control or job logs.
-- Shape: {canonical_location_id, products: [{product_id, expected_product_stock,
-- expected_legacy_stock, expected_variants_md5}]}. No input means no changes.
-- Run the entire file as one transaction after reviewing read-only verify.sql.
-- Not an application migration. No application/CI code imports or runs this file.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public, pg_catalog;

-- Bound the maintenance window and prevent product changes between validation
-- and the stock-only no-op update. A lock conflict aborts after five seconds.
-- EXCLUSIVE also serializes the existing projector's SELECT FOR UPDATE before
-- UPDATE sequence; ordinary SELECTs remain allowed. A weaker table lock can
-- deadlock with that sequence while this repair takes per-product row locks.
LOCK TABLE public.products IN EXCLUSIVE MODE;
LOCK TABLE public.inventory IN SHARE ROW EXCLUSIVE MODE;

DO $preflight$
BEGIN
  IF (SELECT value FROM public.settings WHERE key = 'inventory_ledger_mode')
       IS DISTINCT FROM 'enforce' THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_PREFLIGHT: inventory ledger enforcement changed';
  END IF;

  -- These are the exact reviewed production definitions. An unexpected function
  -- change requires a new review, not a bypass of the existing guards.
  IF EXISTS (
    SELECT 1
      FROM (VALUES
      ('catalog_variant_price_is_valid', '1f7604739bd6c907229cae99ec86b4cc'),
      ('catalog_variant_stock_is_valid', '0cc5ec894b6e9146a924a0ec65a28d9e'),
      ('enforce_payment_stock_reservations', 'b07559fc931a8afae53540d8fea547ce'),
      ('enforce_product_stock_from_variants', '730172702b224a658db7ba7caa1ac03e'),
      ('guard_products_inventory_direct_write', '8e1e4d8b283d1589f96fa35956c686a6'),
      ('prevent_negative_inventory_balance', '9ac8e291e2f247040a44043391fd91a6'),
      ('project_inventory_movement_to_product_stock', 'd389af4de2aba1c3c6ed210196603556'),
      ('reject_direct_legacy_inventory_write', 'ee734ed3defe45fad7d5580ef66c2b28'),
      ('sync_product_to_legacy_inventory_mirror', 'f70ffb7aa0d3de45d872525046305472'),
      ('sync_product_variant_reconciliation', '260d6cb3303bca768fec0e3c24462318'),
      ('validate_product_variants_json', '67c39c9808a8308ce8c2ccee36e2c215')
      ) AS expected(function_name, definition_md5)
      LEFT JOIN pg_proc p
        ON p.oid = to_regprocedure('public.' || expected.function_name || '()')
      -- The two JSON validators have one argument rather than zero.
      LEFT JOIN pg_proc argument_function
        ON argument_function.oid =
          to_regprocedure('public.' || expected.function_name || '(jsonb)')
     WHERE COALESCE(md5(pg_get_functiondef(p.oid)),
                    md5(pg_get_functiondef(argument_function.oid)))
           IS DISTINCT FROM expected.definition_md5
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_PREFLIGHT: reviewed function definition changed';
  END IF;

  IF EXISTS (
    WITH expected(table_name, trigger_name, definition) AS (VALUES
      ('inventory', 'inventory_z_legacy_mirror_readonly', 'CREATE TRIGGER inventory_z_legacy_mirror_readonly BEFORE INSERT OR DELETE OR UPDATE ON public.inventory FOR EACH ROW EXECUTE FUNCTION reject_direct_legacy_inventory_write()'),
      ('products', 'products_a_enforce_variant_stock_projection', 'CREATE TRIGGER products_a_enforce_variant_stock_projection BEFORE INSERT OR UPDATE OF variants, has_variants ON public.products FOR EACH ROW EXECUTE FUNCTION enforce_product_stock_from_variants()'),
      ('products', 'products_sync_legacy_inventory_mirror', 'CREATE TRIGGER products_sync_legacy_inventory_mirror AFTER UPDATE OF stock, low_stock_threshold, price, name, deleted_at, cost_price, cost_price_resolution ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_to_legacy_inventory_mirror()'),
      ('products', 'products_sync_legacy_inventory_mirror_insert', 'CREATE TRIGGER products_sync_legacy_inventory_mirror_insert AFTER INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_to_legacy_inventory_mirror()'),
      ('products', 'products_sync_variant_reconciliation', 'CREATE TRIGGER products_sync_variant_reconciliation AFTER INSERT OR UPDATE OF variants ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_variant_reconciliation()'),
      ('products', 'products_validate_variants_json', 'CREATE TRIGGER products_validate_variants_json BEFORE INSERT OR UPDATE OF variants, has_variants ON public.products FOR EACH ROW EXECUTE FUNCTION validate_product_variants_json()'),
      ('products', 'products_z_guard_inventory_direct_write', 'CREATE TRIGGER products_z_guard_inventory_direct_write BEFORE UPDATE OF stock, variants ON public.products FOR EACH ROW EXECUTE FUNCTION guard_products_inventory_direct_write()')
    ),
    actual AS (
      SELECT c.relname::text AS table_name, t.tgname::text AS trigger_name,
             pg_get_triggerdef(t.oid) AS definition, t.tgenabled
        FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relname IN ('products', 'inventory')
         AND NOT t.tgisinternal
         AND NOT (c.relname = 'products'
           AND t.tgname = 'products_sync_variant_stock_legacy_mirror')
    )
    SELECT 1 FROM expected e FULL JOIN actual a USING (table_name, trigger_name)
     WHERE a.definition IS DISTINCT FROM e.definition
        OR a.tgenabled IS DISTINCT FROM 'O'
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_PREFLIGHT: reviewed trigger set changed';
  END IF;
END;
$preflight$;

DO $install$
DECLARE
  expected_body constant text := $stock_body$
BEGIN
  UPDATE public.inventory
     SET quantity_in_stock = NEW.stock,
         updated_at = now()
   WHERE id = 'PROD-' || NEW.id
     AND quantity_in_stock IS DISTINCT FROM NEW.stock;
  RETURN NEW;
END;
$stock_body$;
  expected_trigger constant text := 'CREATE TRIGGER products_sync_variant_stock_legacy_mirror AFTER UPDATE OF variants, has_variants ON public.products FOR EACH ROW EXECUTE FUNCTION sync_variant_stock_to_legacy_inventory()';
  existing_function oid :=
    to_regprocedure('public.sync_variant_stock_to_legacy_inventory()');
  existing_trigger oid;
BEGIN
  -- Do not overwrite another function with the same name. On reapplication,
  -- verify the exact body, invoker rights, language, return type, and search path.
  IF existing_function IS NULL THEN
    EXECUTE format(
      'CREATE FUNCTION public.sync_variant_stock_to_legacy_inventory()
       RETURNS trigger LANGUAGE plpgsql
       SET search_path = pg_catalog, public AS %L',
      expected_body
    );
  ELSIF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
     WHERE p.oid = existing_function AND p.prosrc = expected_body
       AND NOT p.prosecdef AND l.lanname = 'plpgsql'
       AND p.prorettype = 'trigger'::regtype
       AND p.proconfig = ARRAY['search_path=pg_catalog, public']::text[]
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_INSTALL: existing function is not the reviewed fix';
  END IF;

  SELECT oid INTO existing_trigger FROM pg_trigger
   WHERE tgrelid = 'public.products'::regclass
     AND tgname = 'products_sync_variant_stock_legacy_mirror';
  IF existing_trigger IS NULL THEN
    EXECUTE expected_trigger;
  ELSIF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE oid = existing_trigger AND tgenabled = 'O'
       AND pg_get_triggerdef(oid) = expected_trigger
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_INSTALL: existing trigger is not the reviewed fix';
  END IF;
END;
$install$;

CREATE TEMP TABLE reviewed_variant_stock_mirror_scope (
  main_location_id text NOT NULL CHECK (length(main_location_id) > 0)
) ON COMMIT DROP;
CREATE TEMP TABLE reviewed_variant_stock_mirror_manifest (
  product_id text PRIMARY KEY CHECK (length(product_id) > 0),
  expected_product_stock integer NOT NULL CHECK (expected_product_stock >= 0),
  expected_legacy_stock integer NOT NULL,
  expected_variants_md5 text NOT NULL CHECK (expected_variants_md5 ~ '^[0-9a-f]{32}$'),
  repaired boolean NOT NULL DEFAULT false
) ON COMMIT DROP;

DO $manifest$
DECLARE
  manifest jsonb := NULLIF(current_setting('aquavo.legacy_variant_stock_manifest', true), '')::jsonb;
BEGIN
  IF manifest IS NULL OR jsonb_typeof(manifest) IS DISTINCT FROM 'object'
     OR jsonb_typeof(manifest->'products') IS DISTINCT FROM 'array'
     OR jsonb_array_length(manifest->'products') NOT BETWEEN 1 AND 100
     OR jsonb_typeof(manifest->'canonical_location_id') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_MANIFEST: a bounded, explicitly reviewed private manifest is required';
  END IF;
  INSERT INTO reviewed_variant_stock_mirror_scope(main_location_id)
    VALUES (manifest->>'canonical_location_id');
  INSERT INTO reviewed_variant_stock_mirror_manifest
    (product_id, expected_product_stock, expected_legacy_stock, expected_variants_md5)
    SELECT product_id, expected_product_stock, expected_legacy_stock, expected_variants_md5
      FROM jsonb_to_recordset(manifest->'products') AS item(
        product_id text, expected_product_stock integer,
        expected_legacy_stock integer, expected_variants_md5 text
      );
END;
$manifest$;

DO $repair$
DECLARE
  item record;
  product_before jsonb;
  mirror_before jsonb;
  reconciliation_before jsonb;
  movements_before text;
  main_location text;
  variant_total bigint;
  current_legacy_stock integer;
  changed_rows integer;
BEGIN
  IF (SELECT count(*) FROM reviewed_variant_stock_mirror_manifest) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: expected a bounded, reviewed manifest';
  END IF;

  SELECT id INTO main_location FROM public.inventory_locations
   WHERE code = 'MAIN' AND is_active = true;
  IF (SELECT count(*) FROM public.inventory_locations WHERE code = 'MAIN' AND is_active = true) <> 1
     OR main_location IS DISTINCT FROM (SELECT main_location_id FROM reviewed_variant_stock_mirror_scope) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: reviewed active MAIN location changed';
  END IF;

  FOR item IN SELECT * FROM reviewed_variant_stock_mirror_manifest ORDER BY product_id LOOP
    SELECT to_jsonb(p) INTO product_before FROM public.products p
     WHERE p.id = item.product_id FOR UPDATE;
    SELECT to_jsonb(i) INTO mirror_before FROM public.inventory i
     WHERE i.id = 'PROD-' || item.product_id FOR UPDATE;

    IF product_before IS NULL OR mirror_before IS NULL THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: product or existing mirror missing for %', item.product_id;
    END IF;
    IF product_before->'has_variants' IS DISTINCT FROM 'true'::jsonb
       OR jsonb_typeof(product_before->'variants') IS DISTINCT FROM 'array'
       OR md5((product_before->'variants')::text) IS DISTINCT FROM item.expected_variants_md5
       OR (product_before->>'stock')::integer IS DISTINCT FROM item.expected_product_stock THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: reviewed product snapshot changed for %', item.product_id;
    END IF;

    SELECT COALESCE(sum((v->>'stock')::bigint), 0) INTO variant_total
      FROM jsonb_array_elements(product_before->'variants') v
     WHERE NOT COALESCE((v->>'isArchived')::boolean, false);
    IF variant_total IS DISTINCT FROM item.expected_product_stock::bigint OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(product_before->'variants') v
       WHERE NOT COALESCE((v->>'isArchived')::boolean, false)
         AND (v->>'stock')::bigint IS DISTINCT FROM (
           SELECT COALESCE(sum(m.quantity_delta), 0)
             FROM public.inventory_movements m
            WHERE m.product_id = item.product_id
              AND m.variant_id = v->>'id' AND m.location_id = main_location
         )
    ) THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: canonical variant stock differs for %', item.product_id;
    END IF;

    current_legacy_stock := (mirror_before->>'quantity_in_stock')::integer;
    IF current_legacy_stock IS DISTINCT FROM item.expected_legacy_stock
       AND current_legacy_stock IS DISTINCT FROM item.expected_product_stock THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: reviewed legacy quantity changed for %', item.product_id;
    END IF;

    SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.variant_id), '[]'::jsonb)
      INTO reconciliation_before FROM public.product_variant_reconciliation r
     WHERE r.product_id = item.product_id;
    SELECT md5(COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.id), '[]'::jsonb)::text)
      INTO movements_before FROM public.inventory_movements m
     WHERE m.product_id = item.product_id;

    IF current_legacy_stock IS DISTINCT FROM item.expected_product_stock THEN
      -- This SET list is intentional. It runs the new stock-only trigger plus
      -- unchanged validation/stock derivation; it skips the broad cost/price
      -- mirror and variants-only reconciliation trigger. No guard is disabled.
      UPDATE public.products SET has_variants = has_variants
       WHERE id = item.product_id;
      GET DIAGNOSTICS changed_rows = ROW_COUNT;
      IF changed_rows <> 1 THEN
        RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: unexpected product row count';
      END IF;
      UPDATE reviewed_variant_stock_mirror_manifest SET repaired = true
       WHERE product_id = item.product_id;
    END IF;

    -- The no-op must not change ANY logical product field or reconciliation
    -- state, including pending placeholders and NULL/unresolved costs.
    IF (SELECT to_jsonb(p) FROM public.products p WHERE p.id = item.product_id)
         IS DISTINCT FROM product_before
       OR (SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.variant_id), '[]'::jsonb)
             FROM public.product_variant_reconciliation r WHERE r.product_id = item.product_id)
         IS DISTINCT FROM reconciliation_before THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: product/reconciliation changed for %', item.product_id;
    END IF;
    IF (SELECT to_jsonb(i) - 'quantity_in_stock' - 'updated_at'
          FROM public.inventory i WHERE i.id = 'PROD-' || item.product_id)
         IS DISTINCT FROM (mirror_before - 'quantity_in_stock' - 'updated_at')
       OR (SELECT i.quantity_in_stock FROM public.inventory i WHERE i.id = 'PROD-' || item.product_id)
         IS DISTINCT FROM item.expected_product_stock THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: unexpected mirror change for %', item.product_id;
    END IF;
    IF (SELECT md5(COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.id), '[]'::jsonb)::text)
          FROM public.inventory_movements m WHERE m.product_id = item.product_id)
         IS DISTINCT FROM movements_before THEN
      RAISE EXCEPTION 'LEGACY_MIRROR_REPAIR: inventory movement changed for %', item.product_id;
    END IF;
  END LOOP;
END;
$repair$;

SELECT product_id, expected_legacy_stock AS reviewed_previous_quantity,
       expected_product_stock AS verified_current_quantity, repaired
  FROM reviewed_variant_stock_mirror_manifest ORDER BY product_id;
COMMIT;
