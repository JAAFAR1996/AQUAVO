import { sql, type SQL } from "drizzle-orm";

// All fragments below use fixed aliases o (orders) and cp (customer_profiles).
// A checkout flag from a cached storefront, a profile boolean or an old
// "order:" event is never proof that this customer chose this checkbox.
export const hasOptionalConsent = sql`(
  COALESCE(o.is_test,false)=false
  AND o.whatsapp_marketing_opt_in=true
  AND o.whatsapp_marketing_opt_in_at IS NOT NULL
  AND cp.whatsapp_marketing_opt_out_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.customer_messaging_consent_events proof
    WHERE proof.source=CASE WHEN o.source='whatsapp' THEN 'whatsapp' ELSE 'checkout' END
      AND proof.source_event_id='order:' || o.id
      AND proof.order_id=o.id
      AND proof.customer_phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
      AND proof.event_type='marketing_opt_in'
      AND proof.occurred_at=o.whatsapp_marketing_opt_in_at
      AND proof.metadata->>'control' IN ('optional-v2','terms-bundled-v1')
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.customer_messaging_consent_events revoked
    WHERE revoked.customer_phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
      AND revoked.event_type='marketing_opt_out'
  )
)`;

// Which control the customer actually ticked: a separate optional checkbox, or
// the single checkout checkbox that names the WhatsApp messages with the terms.
export const WHATSAPP_CONSENT_CONTROLS = ["optional-v2", "terms-bundled-v1"] as const;
export type WhatsappConsentControl = typeof WHATSAPP_CONSENT_CONTROLS[number];

type Executor = { execute(query: SQL): PromiseLike<unknown> };
type Savepoint = { transaction<T>(run: (tx: Executor) => Promise<T>): Promise<T> };

// Only invoked inside the fresh INSERT path. Never called on replay or repair.
// Saving a consent must not make a sale depend on CRM availability.
export async function captureOptionalConsent(
  tx: Savepoint,
  orderId: string,
  control: WhatsappConsentControl = "optional-v2",
) {
  try {
    await tx.transaction(async sp => {
      await sp.execute(sql`
        INSERT INTO public.customer_messaging_consent_events
          (customer_phone,order_id,event_type,source,source_event_id,metadata,occurred_at)
        SELECT public.aquavo_normalize_iraqi_phone(o.customer_phone), o.id, 'marketing_opt_in',
          CASE WHEN o.source='whatsapp' THEN 'whatsapp' ELSE 'checkout' END,
          'order:' || o.id,
          jsonb_build_object('channel','whatsapp','control',${control}::text,
            'purpose','delivery_care_and_replenishment'), o.whatsapp_marketing_opt_in_at
        FROM public.orders o
        LEFT JOIN public.customer_profiles cp
          ON cp.phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
        WHERE o.id=${orderId} AND COALESCE(o.is_test,false)=false
          AND o.whatsapp_marketing_opt_in=true AND o.whatsapp_marketing_opt_in_at IS NOT NULL
          AND public.aquavo_normalize_iraqi_phone(o.customer_phone) IS NOT NULL
          AND cp.whatsapp_marketing_opt_out_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.customer_messaging_consent_events revoked
            WHERE revoked.customer_phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
              AND revoked.event_type='marketing_opt_out'
          )
        ON CONFLICT (source,source_event_id) WHERE source_event_id IS NOT NULL DO NOTHING
      `);
    });
  } catch {
    console.warn("[AQUAVO] Optional WhatsApp proof missing. Proactive messages blocked.");
  }
}

// Re-check after product selection: STOP may arrive while building the reminder.
export async function stillEligible(db: Executor, orderId: string, phone: string): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT 1 AS eligible FROM public.orders o
    LEFT JOIN public.customer_profiles cp
      ON cp.phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
    WHERE o.id=${orderId} AND public.aquavo_normalize_iraqi_phone(o.customer_phone)=${phone}
      AND o.status='delivered' AND ${hasOptionalConsent}
  `);
  const rows = Array.isArray(result) ? result : (result as { rows?: unknown[] })?.rows;
  return Array.isArray(rows) && rows.length === 1;
}

// Covers both the delivery-care outbox and lifecycle follow-ups. Failure wins
// over local completion. Never treat provider acceptance as delivery.
export const outreachTotals = sql`
  SELECT
    COUNT(*) FILTER (WHERE attempts.status='failed' OR provider_status='failed')::int AS failed,
    COUNT(*) FILTER (WHERE attempts.provider_status='failed')::int AS provider_failed,
    COUNT(*) FILTER (WHERE attempts.status='completed' AND provider_status IN ('delivered','read'))::int AS delivered,
    COUNT(*) FILTER (WHERE attempts.status='completed' AND provider_status='read')::int AS read_count,
    COUNT(*) FILTER (WHERE attempts.status='completed' AND COALESCE(provider_status,'') NOT IN
      ('delivered','read','failed'))::int AS unconfirmed
  FROM (
    SELECT order_id,status,provider_status FROM public.customer_message_jobs WHERE job_type='delivery_care'
    UNION ALL
    SELECT order_id,status,provider_status FROM public.customer_lifecycle_jobs WHERE channel='whatsapp'
  ) attempts
  JOIN public.orders o ON o.id=attempts.order_id
  WHERE COALESCE(o.is_test,false)=false
`;
