-- Read-only production trigger definitions captured from fishweb on 2026-12-01.
-- Synthetic test schema only. No customer data or financial values are copied.
-- All seven installed products/inventory triggers are reproduced exactly.
-- Three movement triggers reproduce the stock path. Purchase/accounting-only
-- movement triggers are listed in live-trigger-snapshot.json but are not invoked
-- by this repair (which must never insert/update/delete an inventory movement).

CREATE TABLE settings (key text PRIMARY KEY, value text);
CREATE TABLE products (
  id text PRIMARY KEY, name text NOT NULL, price numeric, stock integer,
  has_variants boolean, variants jsonb, low_stock_threshold integer,
  cost_price numeric, cost_price_resolution text, deleted_at timestamp,
  updated_at timestamp
);
CREATE TABLE inventory (
  id text PRIMARY KEY, product_id integer, product_name varchar, sku varchar,
  quantity_in_stock integer, reorder_threshold integer,
  landed_cost_per_unit integer, selling_price integer, total_units_sold integer,
  profit_margin_percent real, engagement_score real, is_active boolean,
  updated_at timestamp
);
CREATE TABLE inventory_locations (
  id text PRIMARY KEY, code text, name text, location_type text,
  is_active boolean, metadata jsonb, created_at timestamptz, updated_at timestamptz
);
CREATE TABLE inventory_movements (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  product_id text, variant_id text, location_id text, quantity_delta integer,
  movement_type text, source_type text, source_id text,
  idempotency_key text UNIQUE, unit_cost numeric, currency text,
  happened_at timestamptz, metadata jsonb, created_by text,
  created_at timestamptz DEFAULT now(), reversed_movement_id text
);
CREATE TABLE payment_stock_reservations (
  id text PRIMARY KEY, order_id text, product_id text, variant_id text,
  quantity integer, status text, expires_at timestamptz, release_reason text,
  created_at timestamptz, updated_at timestamptz
);
CREATE TABLE product_variant_reconciliation (
  product_id text, variant_id text, label text, sku text,
  observed_price numeric, observed_original_price numeric,
  observed_stock integer, is_default boolean, specifications jsonb,
  source_snapshot jsonb, reconciliation_status text, is_active boolean,
  approved_canonical_stock integer, updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (product_id,variant_id)
);
CREATE TABLE payment_events (
  id text PRIMARY KEY, order_id text, event_type text, status text,
  amount numeric, currency text, evidence jsonb
);

-- Live definition MD5: 1f7604739bd6c907229cae99ec86b4cc
CREATE OR REPLACE FUNCTION public.catalog_variant_price_is_valid(v jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE p numeric; s numeric;
BEGIN
  IF NOT (v ? 'price') THEN RETURN false; END IF;
  IF v->'price'='null'::jsonb THEN
    IF v->>'priceStatus' IS DISTINCT FROM 'pending'
       OR v->>'availabilityStatus' IS DISTINCT FROM 'coming_soon'
       OR NULLIF(v->>'stock','') IS NULL THEN RETURN false; END IF;
    s:=(v->>'stock')::numeric;
    RETURN s=0;
  END IF;
  IF jsonb_typeof(v->'price') NOT IN ('number','string')
     OR NULLIF(v->>'price','') IS NULL THEN RETURN false; END IF;
  p:=(v->>'price')::numeric;
  RETURN p>0 AND p::text NOT IN ('NaN','Infinity','-Infinity');
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RETURN false;
END $function$
;

-- Live definition MD5: 0cc5ec894b6e9146a924a0ec65a28d9e
CREATE OR REPLACE FUNCTION public.catalog_variant_stock_is_valid(v jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE s numeric;
BEGIN
  IF jsonb_typeof(v->'stock') NOT IN ('number','string')
     OR NULLIF(v->>'stock','') IS NULL THEN RETURN false; END IF;
  s:=(v->>'stock')::numeric;
  RETURN s>=0 AND s=trunc(s) AND s::text NOT IN ('NaN','Infinity','-Infinity');
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RETURN false;
END $function$
;

-- Live definition MD5: b07559fc931a8afae53540d8fea547ce
CREATE OR REPLACE FUNCTION public.enforce_payment_stock_reservations()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_order_id text;
  v_balance numeric;
  v_other_reserved numeric;
BEGIN
  IF NEW.quantity_delta >= 0 OR NEW.movement_type <> 'sale' THEN
    RETURN NEW;
  END IF;

  v_order_id := NULLIF(NEW.metadata->>'order_id', '');

  SELECT COALESCE(SUM(im.quantity_delta), 0)
    INTO v_balance
    FROM public.inventory_movements im
   WHERE im.product_id = NEW.product_id
     AND im.variant_id IS NOT DISTINCT FROM NEW.variant_id
     AND im.location_id = NEW.location_id;

  SELECT COALESCE(SUM(r.quantity), 0)
    INTO v_other_reserved
    FROM public.payment_stock_reservations r
   WHERE r.product_id = NEW.product_id
     AND r.variant_id IS NOT DISTINCT FROM NEW.variant_id
     AND r.status = 'active'
     AND r.expires_at > now()
     AND (v_order_id IS NULL OR r.order_id IS DISTINCT FROM v_order_id);

  IF v_balance + NEW.quantity_delta < v_other_reserved THEN
    RAISE EXCEPTION 'insufficient inventory after active payment reservations for product %, variant %', NEW.product_id, NEW.variant_id
      USING ERRCODE='23514';
  END IF;

  RETURN NEW;
END;
$function$
;

-- Live definition MD5: 730172702b224a658db7ba7caa1ac03e
CREATE OR REPLACE FUNCTION public.enforce_product_stock_from_variants()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE variant_sum bigint; BEGIN IF COALESCE(NEW.has_variants,false)=true THEN IF jsonb_typeof(NEW.variants)<>'array' THEN RAISE EXCEPTION 'variant product % must have a variants array',NEW.id; END IF; IF EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.variants) v WHERE NULLIF(v->>'stock','') IS NULL OR (v->>'stock')::numeric<0 OR trunc((v->>'stock')::numeric)<>(v->>'stock')::numeric) THEN RAISE EXCEPTION 'variant stocks for product % must be non-negative whole numbers',NEW.id; END IF; SELECT COALESCE(SUM((v->>'stock')::bigint),0) INTO variant_sum FROM jsonb_array_elements(NEW.variants) v WHERE NOT COALESCE((v->>'isArchived')::boolean,false); NEW.stock:=variant_sum::integer; END IF; RETURN NEW; END; $function$
;

-- Live definition MD5: 8e1e4d8b283d1589f96fa35956c686a6
CREATE OR REPLACE FUNCTION public.guard_products_inventory_direct_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_mode text;
  v_variant_stock_changed boolean := false;
BEGIN
  SELECT value INTO v_mode FROM public.settings WHERE key='inventory_ledger_mode';
  IF COALESCE(v_mode,'off') <> 'enforce' THEN
    RETURN NEW;
  END IF;
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  IF NEW.stock IS DISTINCT FROM OLD.stock THEN
    RAISE EXCEPTION 'DIRECT_INVENTORY_WRITE_BLOCKED: product stock must be changed through inventory_movements';
  END IF;
  WITH oldv AS (
    SELECT e->>'id' AS variant_id,
           COALESCE(NULLIF(e->>'stock','')::integer,0) AS stock
    FROM jsonb_array_elements(
      CASE WHEN COALESCE(OLD.has_variants,false)
        THEN COALESCE(OLD.variants,'[]'::jsonb)
        ELSE '[]'::jsonb
      END
    ) e
  ),
  newv AS (
    SELECT e->>'id' AS variant_id,
           COALESCE(NULLIF(e->>'stock','')::integer,0) AS stock
    FROM jsonb_array_elements(
      CASE WHEN COALESCE(NEW.has_variants,false)
        THEN COALESCE(NEW.variants,'[]'::jsonb)
        ELSE '[]'::jsonb
      END
    ) e
  )
  SELECT EXISTS(
    SELECT 1
    FROM oldv o
    FULL OUTER JOIN newv n USING (variant_id)
    WHERE COALESCE(o.stock,0) IS DISTINCT FROM COALESCE(n.stock,0)
  )
  INTO v_variant_stock_changed;
  IF v_variant_stock_changed THEN
    RAISE EXCEPTION 'DIRECT_VARIANT_STOCK_WRITE_BLOCKED: variant stock must be changed through inventory_movements';
  END IF;
  RETURN NEW;
END;
$function$
;

-- Live definition MD5: 9ac8e291e2f247040a44043391fd91a6
CREATE OR REPLACE FUNCTION public.prevent_negative_inventory_balance()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE current_balance bigint; lock_key text; BEGIN lock_key:=NEW.product_id||'|'||COALESCE(NEW.variant_id,'')||'|'||NEW.location_id; PERFORM pg_advisory_xact_lock(hashtextextended(lock_key,0)); SELECT COALESCE(SUM(quantity_delta),0) INTO current_balance FROM inventory_movements WHERE product_id=NEW.product_id AND variant_id IS NOT DISTINCT FROM NEW.variant_id AND location_id=NEW.location_id; IF current_balance+NEW.quantity_delta<0 THEN RAISE EXCEPTION 'insufficient canonical inventory balance for product %, variant %, location %',NEW.product_id,NEW.variant_id,NEW.location_id; END IF; RETURN NEW; END; $function$
;

-- Live definition MD5: d389af4de2aba1c3c6ed210196603556
CREATE OR REPLACE FUNCTION public.project_inventory_movement_to_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE main_location text; DECLARE current_balance bigint; DECLARE variant_product boolean; BEGIN SELECT id INTO main_location FROM inventory_locations WHERE code='MAIN' AND is_active=true LIMIT 1; IF main_location IS NULL OR NEW.location_id<>main_location THEN RETURN NEW; END IF; SELECT has_variants INTO variant_product FROM products WHERE id=NEW.product_id FOR UPDATE; SELECT COALESCE(SUM(quantity_delta),0) INTO current_balance FROM inventory_movements WHERE product_id=NEW.product_id AND variant_id IS NOT DISTINCT FROM NEW.variant_id AND location_id=NEW.location_id; IF NEW.variant_id IS NULL THEN IF COALESCE(variant_product,false)=false THEN UPDATE products SET stock=current_balance::integer,updated_at=now() WHERE id=NEW.product_id; END IF; ELSE UPDATE products p SET variants=(SELECT jsonb_agg(CASE WHEN elem->>'id'=NEW.variant_id THEN jsonb_set(elem,'{stock}',to_jsonb(current_balance::integer),false) ELSE elem END ORDER BY ord) FROM jsonb_array_elements(p.variants) WITH ORDINALITY AS x(elem,ord)),updated_at=now() WHERE p.id=NEW.product_id AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.variants) z WHERE z->>'id'=NEW.variant_id); UPDATE product_variant_reconciliation SET observed_stock=current_balance::integer,approved_canonical_stock=current_balance::integer,reconciliation_status='approved',updated_at=now() WHERE product_id=NEW.product_id AND variant_id=NEW.variant_id; END IF; RETURN NEW; END; $function$
;

-- Live definition MD5: ee734ed3defe45fad7d5580ef66c2b28
CREATE OR REPLACE FUNCTION public.reject_direct_legacy_inventory_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ BEGIN IF pg_trigger_depth() <= 1 THEN RAISE EXCEPTION 'LEGACY_INVENTORY_DIRECT_WRITE_BLOCKED: public.inventory is a compatibility mirror; use inventory_movements'; END IF; IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END; $function$
;

-- Live definition MD5: f70ffb7aa0d3de45d872525046305472
CREATE OR REPLACE FUNCTION public.sync_product_to_legacy_inventory_mirror()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE v_legacy_product_id integer; v_landed integer; v_margin real; BEGIN SELECT product_id INTO v_legacy_product_id FROM public.inventory WHERE id='PROD-'||NEW.id LIMIT 1; IF v_legacy_product_id IS NULL THEN v_legacy_product_id:=((abs(hashtextextended(NEW.id,0)) % 1000000000)+1000000000)::integer; END IF; IF NEW.cost_price_resolution='known' AND NEW.cost_price IS NOT NULL THEN v_landed:=ROUND(NEW.cost_price)::integer; ELSE v_landed:=NULL; END IF; IF NEW.price>0 AND v_landed IS NOT NULL THEN v_margin:=(((NEW.price-v_landed)/NEW.price)*100)::real; ELSE v_margin:=NULL; END IF; INSERT INTO public.inventory(id,product_id,product_name,sku,quantity_in_stock,reorder_threshold,landed_cost_per_unit,selling_price,total_units_sold,profit_margin_percent,engagement_score,is_active,updated_at) VALUES('PROD-'||NEW.id,v_legacy_product_id,NEW.name,'PROD-'||NEW.id,NEW.stock,NEW.low_stock_threshold,v_landed,ROUND(NEW.price)::integer,0,v_margin,0,(NEW.deleted_at IS NULL),now()) ON CONFLICT(id) DO UPDATE SET product_name=EXCLUDED.product_name,quantity_in_stock=EXCLUDED.quantity_in_stock,reorder_threshold=EXCLUDED.reorder_threshold,landed_cost_per_unit=COALESCE(EXCLUDED.landed_cost_per_unit,public.inventory.landed_cost_per_unit),selling_price=EXCLUDED.selling_price,profit_margin_percent=COALESCE(EXCLUDED.profit_margin_percent,public.inventory.profit_margin_percent),is_active=EXCLUDED.is_active,updated_at=now(); RETURN NEW; END; $function$
;

-- Live definition MD5: 260d6cb3303bca768fec0e3c24462318
CREATE OR REPLACE FUNCTION public.sync_product_variant_reconciliation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  UPDATE product_variant_reconciliation
  SET is_active=false,
      is_default=false,
      updated_at=now()
  WHERE product_id=NEW.id;

  INSERT INTO product_variant_reconciliation(
    product_id,variant_id,label,sku,observed_price,observed_original_price,
    observed_stock,is_default,specifications,source_snapshot,
    reconciliation_status,is_active
  )
  SELECT
    NEW.id,
    x.value->>'id',
    COALESCE(NULLIF(x.value->>'label',''),x.value->>'id'),
    NULLIF(x.value->>'sku',''),
    CASE WHEN NULLIF(x.value->>'price','') IS NULL THEN NULL ELSE (x.value->>'price')::numeric END,
    CASE WHEN NULLIF(x.value->>'originalPrice','') IS NULL THEN NULL ELSE (x.value->>'originalPrice')::numeric END,
    CASE WHEN NULLIF(x.value->>'stock','') IS NULL THEN NULL ELSE (x.value->>'stock')::integer END,
    COALESCE((x.value->>'isDefault')::boolean,false) AND NOT COALESCE((x.value->>'isArchived')::boolean,false),
    COALESCE(x.value->'specifications','{}'::jsonb),
    x.value,
    CASE
      WHEN NULLIF(x.value->>'stock','') IS NOT NULL AND (x.value->>'stock')::integer<0
        THEN 'conflict'
      ELSE 'pending'
    END,
    NOT COALESCE((x.value->>'isArchived')::boolean,false)
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(NEW.variants)='array' THEN NEW.variants ELSE '[]'::jsonb END
  ) x(value)
  WHERE NULLIF(x.value->>'id','') IS NOT NULL
  ON CONFLICT(product_id,variant_id) DO UPDATE SET
    label=EXCLUDED.label,
    sku=EXCLUDED.sku,
    observed_price=EXCLUDED.observed_price,
    observed_original_price=EXCLUDED.observed_original_price,
    observed_stock=EXCLUDED.observed_stock,
    is_default=EXCLUDED.is_default,
    specifications=EXCLUDED.specifications,
    source_snapshot=EXCLUDED.source_snapshot,
    is_active=EXCLUDED.is_active,
    reconciliation_status=CASE
      WHEN product_variant_reconciliation.reconciliation_status='approved'
        THEN product_variant_reconciliation.reconciliation_status
      ELSE EXCLUDED.reconciliation_status
    END,
    updated_at=now();
  RETURN NEW;
END;
$function$
;

-- Live definition MD5: 67c39c9808a8308ce8c2ccee36e2c215
CREATE OR REPLACE FUNCTION public.validate_product_variants_json()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE duplicate_ids integer; default_count integer; v jsonb; old_variants jsonb;
BEGIN
  IF NEW.variants IS NULL THEN RETURN NEW; END IF;
  IF jsonb_typeof(NEW.variants)<>'array' THEN
    RAISE EXCEPTION 'product variants must be a JSON array';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.variants) x(value)
            WHERE jsonb_typeof(x.value)<>'object' OR NULLIF(x.value->>'id','') IS NULL) THEN
    RAISE EXCEPTION 'every product variant must have a non-empty id';
  END IF;
  SELECT COUNT(*)-COUNT(DISTINCT x.value->>'id'),
         COUNT(*) FILTER(WHERE COALESCE((x.value->>'isDefault')::boolean,false) AND NOT COALESCE((x.value->>'isArchived')::boolean,false))
  INTO duplicate_ids,default_count FROM jsonb_array_elements(NEW.variants) x(value);
  IF duplicate_ids>0 THEN RAISE EXCEPTION 'product variants contain duplicate ids'; END IF;
  IF default_count>1 THEN RAISE EXCEPTION 'a product can have at most one default variant'; END IF;
  old_variants:='[]'::jsonb;
  IF TG_OP='UPDATE' AND jsonb_typeof(OLD.variants)='array' THEN old_variants:=OLD.variants; END IF;
  FOR v IN SELECT value FROM jsonb_array_elements(NEW.variants) LOOP
    -- Preserve unchanged legacy malformed values, but never introduce or worsen one.
    IF NOT public.catalog_variant_stock_is_valid(v) AND NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(old_variants) o(value)
      WHERE o.value->>'id'=v->>'id'
        AND NOT public.catalog_variant_stock_is_valid(o.value)
        AND o.value->'stock' IS NOT DISTINCT FROM v->'stock'
    ) THEN RAISE EXCEPTION 'new or worsened variant stock must be a non-negative whole number'; END IF;
    IF NOT public.catalog_variant_price_is_valid(v) AND NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(old_variants) o(value)
      WHERE o.value->>'id'=v->>'id'
        AND NOT public.catalog_variant_price_is_valid(o.value)
        AND o.value->'price' IS NOT DISTINCT FROM v->'price'
        AND o.value->'stock' IS NOT DISTINCT FROM v->'stock'
        AND o.value->'priceStatus' IS NOT DISTINCT FROM v->'priceStatus'
        AND o.value->'availabilityStatus' IS NOT DISTINCT FROM v->'availabilityStatus'
    ) THEN RAISE EXCEPTION 'new or worsened variant price must be greater than zero or explicitly pending at zero stock'; END IF;
  END LOOP;
  RETURN NEW;
END $function$
;

-- BEGIN LIVE TRIGGERS
CREATE TRIGGER inventory_z_legacy_mirror_readonly BEFORE INSERT OR DELETE OR UPDATE ON public.inventory FOR EACH ROW EXECUTE FUNCTION reject_direct_legacy_inventory_write();

CREATE TRIGGER inventory_movements_payment_reservation_guard BEFORE INSERT ON public.inventory_movements FOR EACH ROW WHEN ((new.quantity_delta < 0)) EXECUTE FUNCTION enforce_payment_stock_reservations();

CREATE TRIGGER inventory_movements_prevent_negative BEFORE INSERT ON public.inventory_movements FOR EACH ROW EXECUTE FUNCTION prevent_negative_inventory_balance();

CREATE TRIGGER inventory_movements_project_product_stock AFTER INSERT ON public.inventory_movements FOR EACH ROW EXECUTE FUNCTION project_inventory_movement_to_product_stock();

CREATE TRIGGER products_a_enforce_variant_stock_projection BEFORE INSERT OR UPDATE OF variants, has_variants ON public.products FOR EACH ROW EXECUTE FUNCTION enforce_product_stock_from_variants();

CREATE TRIGGER products_sync_legacy_inventory_mirror AFTER UPDATE OF stock, low_stock_threshold, price, name, deleted_at, cost_price, cost_price_resolution ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_to_legacy_inventory_mirror();

CREATE TRIGGER products_sync_legacy_inventory_mirror_insert AFTER INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_to_legacy_inventory_mirror();

CREATE TRIGGER products_sync_variant_reconciliation AFTER INSERT OR UPDATE OF variants ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_variant_reconciliation();

CREATE TRIGGER products_validate_variants_json BEFORE INSERT OR UPDATE OF variants, has_variants ON public.products FOR EACH ROW EXECUTE FUNCTION validate_product_variants_json();

CREATE TRIGGER products_z_guard_inventory_direct_write BEFORE UPDATE OF stock, variants ON public.products FOR EACH ROW EXECUTE FUNCTION guard_products_inventory_direct_write();
