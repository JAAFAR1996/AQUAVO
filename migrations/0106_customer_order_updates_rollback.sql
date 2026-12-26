-- Stops queuing. Sent rows are kept as history, so the wider type check stays.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TRIGGER IF EXISTS trg_orders_customer_updates ON public.orders;
DROP FUNCTION IF EXISTS public.aquavo_enqueue_order_updates();
UPDATE public.customer_message_jobs
   SET status = 'cancelled', cancelled_at = clock_timestamp(), last_error_code = 'ORDER_UPDATES_ROLLED_BACK',
       updated_at = clock_timestamp()
 WHERE job_type = 'order_invoice' AND status = 'pending';
DELETE FROM public.schema_migrations WHERE version = '0106_customer_order_updates';
COMMIT;
