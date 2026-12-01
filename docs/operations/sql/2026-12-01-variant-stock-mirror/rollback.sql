-- MANUAL ROLLBACK ONLY. Requires explicit approval for production execution.
-- Removes only the added compatibility trigger/function. Correct quantities and
-- all sale/payment history remain unchanged; stale counts are never restored.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public, pg_catalog;
LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;

DO $rollback$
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
  SELECT oid INTO existing_trigger FROM pg_trigger
   WHERE tgrelid = 'public.products'::regclass
     AND tgname = 'products_sync_variant_stock_legacy_mirror';

  IF existing_function IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
     WHERE p.oid = existing_function AND p.prosrc = expected_body
       AND NOT p.prosecdef AND l.lanname = 'plpgsql'
       AND p.prorettype = 'trigger'::regtype
       AND p.proconfig = ARRAY['search_path=pg_catalog, public']::text[]
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_ROLLBACK: function changed; review before removing it';
  END IF;
  IF existing_trigger IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE oid = existing_trigger AND tgenabled = 'O'
       AND pg_get_triggerdef(oid) = expected_trigger
  ) THEN
    RAISE EXCEPTION 'LEGACY_MIRROR_ROLLBACK: trigger changed; review before removing it';
  END IF;

  IF existing_trigger IS NOT NULL THEN
    DROP TRIGGER products_sync_variant_stock_legacy_mirror ON public.products;
  END IF;
  IF existing_function IS NOT NULL THEN
    -- RESTRICT is intentional: unexpected dependencies must not be cascaded.
    DROP FUNCTION public.sync_variant_stock_to_legacy_inventory() RESTRICT;
  END IF;
END;
$rollback$;
COMMIT;
