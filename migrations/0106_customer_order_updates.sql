-- Queues the WhatsApp invoice message with the order itself.
-- Safe to apply before the app: the worker sends nothing until its settings exist.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.customer_message_jobs DROP CONSTRAINT IF EXISTS customer_message_jobs_type_chk;
ALTER TABLE public.customer_message_jobs ADD CONSTRAINT customer_message_jobs_type_chk
  CHECK (job_type IN ('delivery_care', 'review_request', 'review_reminder', 'order_invoice'));

CREATE OR REPLACE FUNCTION public.aquavo_enqueue_order_updates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF COALESCE(NEW.is_test, false) THEN
    RETURN NEW;
  END IF;

  -- Cash orders are inserted as pending. Online orders reach pending only after
  -- their payment is verified, so an abandoned payment never gets an invoice.
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status = 'pending_payment') THEN
    INSERT INTO public.customer_message_jobs (order_id, job_type, due_at, metadata)
    VALUES (NEW.id, 'order_invoice', clock_timestamp() + interval '1 minute',
      jsonb_build_object('source', 'order_placed'))
    ON CONFLICT (order_id, job_type) DO NOTHING;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A message must never block a sale or a status change.
  RAISE WARNING 'aquavo_enqueue_order_updates skipped: %', SQLSTATE;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS trg_orders_customer_updates ON public.orders;
CREATE TRIGGER trg_orders_customer_updates
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.aquavo_enqueue_order_updates();

DO $ledger$
DECLARE v_checksum text := current_setting('aquavo.migration_checksum', true);
BEGIN
  IF v_checksum IS NULL OR v_checksum !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION '0106_REQUIRES_ACTUAL_FILE_SHA256';
  END IF;
  IF EXISTS (SELECT 1 FROM public.schema_migrations
    WHERE version = '0106_customer_order_updates' AND checksum IS DISTINCT FROM v_checksum) THEN
    RAISE EXCEPTION '0106_MIGRATION_CHECKSUM_MISMATCH';
  END IF;
  INSERT INTO public.schema_migrations (version, checksum, notes)
  VALUES ('0106_customer_order_updates', v_checksum, 'WhatsApp invoice message.')
  ON CONFLICT (version) DO NOTHING;
END $ledger$;
COMMIT;
