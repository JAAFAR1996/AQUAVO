import { sql } from "drizzle-orm";
import { getDb } from "../db.js";
import { buildCustomerFirstName, normalizeIraqiWhatsAppPhone, retryDelayMs } from "./customer-messaging.js";
import { sendTelegramMessage } from "./order-notifications.js";
import { pieceUrls } from "../../shared/receipt-pieces.js";
import { renderOrderReceiptImage, type ReceiptImageOrder } from "./order-receipt-image.js";
import { loadPiecePictures } from "./receipt-piece-pictures.js";
import { reconcileWhatsAppProviderEvents } from "./whatsapp-provider-status.js";

/**
 * One transactional WhatsApp message per order, sent after the order is placed
 * (or its online payment is verified): the printed receipt as a picture, the
 * tracking number, and one button that opens the live tracking page. The page
 * follows every status change, so no second "shipped" message is needed.
 *
 * Migration 0106 queues it inside the order transaction, one row per order, so a
 * customer is never messaged twice. The five-minute customer-messaging worker
 * sends it. An unclear network result is
 * never resent, because the customer may already have the message.
 */
const REQUEST_TIMEOUT_MS = 7_000;
const UPLOAD_TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 5;
const MAX_LIMIT = 10;
const STALE_LEASE_MINUTES = 10;
/** An invoice message this late would only confuse the customer. */
const MAX_AGE_HOURS = 24;

const SENDABLE_STATUSES: ReadonlySet<string> = new Set(["pending", "confirmed", "processing", "shipped"]);

type Row = Record<string, unknown>;
type StoredItem = {
  productId?: string; productName?: string; variantId?: string; variantLabel?: string;
  quantity?: number; priceAtPurchase?: number | string; lineTotal?: number | string;
};

type Config = {
  apiVersion: string;
  phoneNumberId: string;
  accessToken: string;
  languageCode: string;
  template: string;
  activationAt: Date;
};

type TemplateParts = { body: string[]; trackingSuffix: string; imageId: string };

class SendError extends Error {
  constructor(readonly code: string, readonly retryable: boolean) {
    super(code);
    this.name = "OrderUpdateSendError";
  }
}

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result as Row[];
  const rows = (result as { rows?: Row[] } | null)?.rows;
  return Array.isArray(rows) ? rows : [];
}

/** Off unless every setting is present, so deploying the code alone sends nothing. */
export function readOrderUpdatesConfig(env: NodeJS.ProcessEnv = process.env, now = new Date()): Config | null {
  if (env.WHATSAPP_CLOUD_ENABLED?.trim().toLowerCase() !== "true") return null;
  const apiVersion = env.WHATSAPP_API_VERSION?.trim() ?? "";
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "";
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
  const template = env.WHATSAPP_ORDER_INVOICE_TEMPLATE?.trim() ?? "";
  const activationRaw = env.WHATSAPP_ORDER_UPDATES_ACTIVATION_AT?.trim() ?? "";
  const activationAt = new Date(activationRaw || Number.NaN);
  if (!/^v\d+\.\d+$/.test(apiVersion) || !/^\d+$/.test(phoneNumberId) || !accessToken) return null;
  if (!template) return null;
  if (!Number.isFinite(activationAt.getTime()) || activationAt > now) return null;
  return {
    apiVersion,
    phoneNumberId,
    accessToken,
    languageCode: env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "ar",
    template,
    activationAt,
  };
}

function formatIqd(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} دينار`;
}

/** Null when the stored order cannot produce a complete, correct receipt. */
function receiptFromRow(row: Row): ReceiptImageOrder | null {
  const stored = typeof row.items === "string" ? JSON.parse(row.items) as unknown : row.items;
  const items = (Array.isArray(stored) ? stored as StoredItem[] : []).map((item) => {
    const quantity = Number(item.quantity);
    return {
      name: String(item.productName || item.productId || ""),
      variantLabel: item.variantLabel || undefined,
      quantity,
      total: item.lineTotal == null ? Number(item.priceAtPurchase) * quantity : Number(item.lineTotal),
    };
  });
  const receipt: ReceiptImageOrder = {
    orderNumber: String(row.order_number ?? ""),
    // orders.created_at is stored as UTC without a zone, so the query returns epoch seconds.
    createdAt: new Date(Number(row.created_epoch) * 1000),
    locale: row.locale === "ckb" || row.locale === "en" ? row.locale : "ar",
    items,
    deliveryFee: Number(row.shipping_cost ?? 0),
    discount: Number(row.discount_total ?? 0) + Number(row.points_discount ?? 0) + Number(row.cashback_used ?? 0),
    total: Number(row.payable_total),
    isPaid: row.payment_status === "paid",
  };
  const numbers = [receipt.createdAt.getTime(), receipt.deliveryFee, receipt.discount, receipt.total,
    ...items.flatMap((item) => [item.quantity, item.total])];
  return receipt.orderNumber && items.length > 0 && items.every((item) => item.name) && numbers.every(Number.isFinite)
    ? receipt : null;
}

/** Same choice as the order page: the chosen option's picture first, then the product's. */
async function pieceUrlsFromRow(row: Row): Promise<string[]> {
  try {
    const stored = typeof row.items === "string" ? JSON.parse(row.items) as unknown : row.items;
    const items = (Array.isArray(stored) ? stored as StoredItem[] : []).filter((item) => item.productId);
    const db = getDb();
    if (!db || items.length === 0) return [];
    const ids = sql.join([...new Set(items.map((item) => String(item.productId)))].map((id) => sql`${id}`), sql`,`);
    const products = new Map(rowsOf(await db.execute(sql`
      SELECT id,images,variants FROM public.products WHERE id IN (${ids})
    `)).map((product) => [String(product.id), product]));
    return pieceUrls(items.map((item) => {
      const product = products.get(String(item.productId));
      const variants = Array.isArray(product?.variants) ? product.variants as Array<{ id?: string; image?: string }> : [];
      const images = Array.isArray(product?.images) ? product.images as unknown[] : [];
      const image = (item.variantId && variants.find((variant) => variant.id === item.variantId)?.image) || images[0];
      return { image: typeof image === "string" ? image : "" };
    }));
  } catch {
    return [];
  }
}

/** WhatsApp stores the picture itself, so the receipt never needs a public address. */
async function uploadReceipt(config: Config, image: Buffer): Promise<string> {
  const form = new FormData();
  form.set("messaging_product", "whatsapp");
  form.set("type", "image/png");
  form.set("file", new Blob([new Uint8Array(image)], { type: "image/png" }), "receipt.png");
  let response: Response;
  try {
    response = await fetch(
      `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(config.phoneNumberId)}/media`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${config.accessToken}` },
        body: form,
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      },
    );
  } catch {
    // Nothing has reached the customer yet, so trying again is safe.
    throw new SendError("WHATSAPP_MEDIA_NETWORK", true);
  }
  let id = "";
  try { id = String((await response.json() as { id?: string }).id ?? ""); } catch { /* handled below */ }
  if (response.ok && id) return id;
  throw new SendError(`WHATSAPP_MEDIA_HTTP_${response.status}`, response.ok || response.status === 429 || response.status >= 500);
}

async function sendTemplate(config: Config, to: string, parts: TemplateParts): Promise<string> {
  let response: Response;
  try {
    response = await fetch(
      `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "template",
          template: {
            name: config.template,
            language: { code: config.languageCode },
            components: [
              { type: "header", parameters: [{ type: "image", image: { id: parts.imageId } }] },
              { type: "body", parameters: parts.body.map((text) => ({ type: "text", text })) },
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: parts.trackingSuffix }] },
            ],
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    throw new SendError(
      name === "TimeoutError" || name === "AbortError" ? "WHATSAPP_TIMEOUT_AMBIGUOUS" : "WHATSAPP_NETWORK_AMBIGUOUS",
      false,
    );
  }

  let body: { messages?: Array<{ id?: string }>; error?: { code?: number } } = {};
  try { body = await response.json() as typeof body; } catch { /* never log provider bodies */ }
  const wamid = String(body.messages?.[0]?.id ?? "").trim();
  if (response.ok && wamid) return wamid;
  if (response.ok) throw new SendError("WHATSAPP_ACCEPTANCE_AMBIGUOUS", false);
  const metaCode = Number(body.error?.code);
  throw new SendError(
    `WHATSAPP_HTTP_${response.status}${Number.isFinite(metaCode) ? `_META_${metaCode}` : ""}`,
    response.status === 429 || response.status >= 500,
  );
}

async function finishJob(jobId: string, status: "failed" | "cancelled", code: string): Promise<void> {
  await getDb()?.execute(sql`
    UPDATE public.customer_message_jobs
       SET status=${status}::text,
           cancelled_at=CASE WHEN ${status}::text='cancelled' THEN clock_timestamp() ELSE cancelled_at END,
           last_error_code=${code},last_error_at=clock_timestamp(),
           locked_at=NULL,updated_at=clock_timestamp()
     WHERE id=${jobId} AND status='sending'
  `);
}

async function retryJob(jobId: string, attempt: number, code: string): Promise<boolean> {
  const delay = attempt >= MAX_ATTEMPTS ? null : retryDelayMs(attempt);
  if (delay == null) {
    await finishJob(jobId, "failed", code);
    return false;
  }
  await getDb()?.execute(sql`
    UPDATE public.customer_message_jobs
       SET status='pending',due_at=${new Date(Date.now() + delay)},
           last_error_code=${code},last_error_at=clock_timestamp(),
           locked_at=NULL,updated_at=clock_timestamp()
     WHERE id=${jobId} AND status='sending'
  `);
  return true;
}

async function markAccepted(jobId: string, wamid: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const updated = await db.execute(sql`
        UPDATE public.customer_message_jobs
           SET status='completed',provider_message_id=${wamid},provider_status='accepted',
               accepted_at=clock_timestamp(),locked_at=NULL,
               last_error_code=NULL,last_error_at=NULL,updated_at=clock_timestamp()
         WHERE id=${jobId} AND status='sending'
        RETURNING id
      `);
      if (rowsOf(updated).length === 0) {
        // The first write may have committed before its reply was lost.
        const saved = await db.execute(sql`
          SELECT 1 FROM public.customer_message_jobs WHERE id=${jobId} AND provider_message_id=${wamid}
        `);
        return rowsOf(saved).length > 0;
      }
      try { await reconcileWhatsAppProviderEvents(wamid); } catch { /* the worker reconciles later */ }
      return true;
    } catch {
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 75));
    }
  }
  return false;
}

type Outcome = "sent" | "retried" | "failed" | "cancelled" | "noop";

async function dispatch(jobId: string, config: Config): Promise<Outcome> {
  const db = getDb();
  if (!db) return "noop";
  const claimed = rowsOf(await db.execute(sql`
    UPDATE public.customer_message_jobs
       SET status='sending',attempt_count=attempt_count+1,
           locked_at=clock_timestamp(),updated_at=clock_timestamp()
     WHERE id=${jobId} AND status='pending' AND job_type='order_invoice'
       AND created_at >= ${config.activationAt} AND attempt_count < ${MAX_ATTEMPTS}
       AND due_at <= clock_timestamp()
    RETURNING id,order_id,attempt_count
  `))[0];
  if (!claimed) return "noop";
  const attempt = Number(claimed.attempt_count) || 1;

  try {
    const row = rowsOf(await db.execute(sql`
      SELECT o.id,o.order_number,o.customer_name,o.customer_phone,o.status,
             o.locale,o.items,o.shipping_cost,o.discount_total,o.points_discount,o.cashback_used,o.payment_status,
             EXTRACT(EPOCH FROM o.created_at AT TIME ZONE 'UTC') AS created_epoch,
             COALESCE(o.is_test,false) AS is_test,
             COALESCE(o.rounded_total,o.total) AS payable_total,
             (cp.whatsapp_marketing_opt_out_at IS NOT NULL
               AND cp.whatsapp_marketing_opt_out_at >= o.created_at AT TIME ZONE 'UTC') AS stopped
        FROM public.orders o
        LEFT JOIN public.customer_profiles cp
          ON cp.phone=public.aquavo_normalize_iraqi_phone(o.customer_phone)
       WHERE o.id=${String(claimed.order_id)}
       LIMIT 1
    `))[0];

    if (!row || row.is_test === true || !SENDABLE_STATUSES.has(String(row.status))) {
      await finishJob(jobId, "cancelled", "ORDER_UPDATE_NOT_APPLICABLE");
      return "cancelled";
    }
    // Only a STOP sent during this order silences it. Ordering again is a new request.
    if (row.stopped === true) {
      await finishJob(jobId, "cancelled", "CUSTOMER_ASKED_TO_STOP");
      return "cancelled";
    }
    const phone = normalizeIraqiWhatsAppPhone(row.customer_phone);
    if (!phone) {
      await finishJob(jobId, "failed", "INVALID_IRAQI_MOBILE");
      return "failed";
    }
    const firstName = buildCustomerFirstName(row.customer_name);
    const receipt = receiptFromRow(row);
    if (!firstName || !receipt) {
      await finishJob(jobId, "failed", "ORDER_UPDATE_DATA_INCOMPLETE");
      return "failed";
    }

    receipt.pieces = await loadPiecePictures(await pieceUrlsFromRow(row));
    const imageId = await uploadReceipt(config, await renderOrderReceiptImage(receipt));
    const wamid = await sendTemplate(config, phone, {
      body: [firstName, receipt.orderNumber, formatIqd(receipt.total)],
      trackingSuffix: encodeURIComponent(receipt.orderNumber),
      imageId,
    });
    return (await markAccepted(jobId, wamid)) ? "sent" : "failed";
  } catch (error) {
    if (error instanceof SendError) {
      if (error.retryable) return (await retryJob(jobId, attempt, error.code)) ? "retried" : "failed";
      await finishJob(jobId, "failed", error.code);
      return "failed";
    }
    // Nothing reached WhatsApp: SendError covers every outcome of the request itself.
    return (await retryJob(jobId, attempt, "ORDER_UPDATE_INTERNAL_ERROR")) ? "retried" : "failed";
  }
}

/**
 * One Telegram notice per failed message. The November 2026 billing block stopped
 * every template for weeks without anyone being told.
 */
async function alertOwnerAboutFailures(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const failures = rowsOf(await db.execute(sql`
    SELECT job.id,job.last_error_code,o.order_number
      FROM public.customer_message_jobs job
      JOIN public.orders o ON o.id=job.order_id
     WHERE job.job_type='order_invoice'
       AND (job.status='failed' OR job.provider_status='failed')
       AND job.last_error_at >= clock_timestamp() - interval '2 days'
       AND NOT (job.metadata ? 'ownerAlertedAt')
     ORDER BY job.last_error_at
     LIMIT 20
  `));
  if (failures.length === 0) return 0;
  const lines = failures.map((row) => `الطلب ${String(row.order_number)}`);
  const billing = failures.some((row) => String(row.last_error_code).endsWith("_131042"));
  const delivered = await sendTelegramMessage([
    "فواتير واتساب ما وصلت للزبون:",
    ...lines,
    billing ? "السبب: مشكلة دفع بحساب واتساب عند ميتا. راجع إعدادات الدفع." : "تواصل ويا الزبون وراجع رقمه.",
  ].join("\n"));
  if (!delivered) return 0;
  for (const row of failures) {
    await db.execute(sql`
      UPDATE public.customer_message_jobs
         SET metadata=metadata || jsonb_build_object('ownerAlertedAt',clock_timestamp())
       WHERE id=${String(row.id)}
    `);
  }
  return failures.length;
}

export async function runDueOrderUpdates(limit = 5) {
  const totals = { enabled: false, sent: 0, retried: 0, failed: 0, cancelled: 0, alerted: 0 };
  const db = getDb();
  const config = readOrderUpdatesConfig();
  if (!db || !config) return totals;
  totals.enabled = true;

  // Rows queued before activation, or too old to help, are closed without sending.
  await db.execute(sql`
    UPDATE public.customer_message_jobs
       SET status='cancelled',cancelled_at=clock_timestamp(),locked_at=NULL,
           last_error_code='ORDER_UPDATE_TOO_LATE',last_error_at=clock_timestamp(),updated_at=clock_timestamp()
     WHERE job_type='order_invoice' AND status='pending'
       AND (created_at < ${config.activationAt}
         OR created_at < clock_timestamp() - (${MAX_AGE_HOURS}::int * interval '1 hour'))
  `);
  // A crashed worker may already have sent this one, so it is never retried.
  await db.execute(sql`
    UPDATE public.customer_message_jobs
       SET status='failed',locked_at=NULL,
           last_error_code='AMBIGUOUS_STALE_SEND_STATE',last_error_at=clock_timestamp(),updated_at=clock_timestamp()
     WHERE job_type='order_invoice' AND status='sending'
       AND locked_at <= clock_timestamp() - (${STALE_LEASE_MINUTES}::int * interval '1 minute')
  `);

  const due = rowsOf(await db.execute(sql`
    SELECT id FROM public.customer_message_jobs
     WHERE job_type='order_invoice' AND status='pending'
       AND attempt_count < ${MAX_ATTEMPTS} AND due_at <= clock_timestamp()
     ORDER BY due_at,created_at
     LIMIT ${Math.max(1, Math.min(MAX_LIMIT, Math.floor(limit)))}
  `));
  for (const row of due) {
    const outcome = await dispatch(String(row.id), config);
    if (outcome !== "noop") totals[outcome] += 1;
  }
  try { totals.alerted = await alertOwnerAboutFailures(); } catch { /* retried by the next run */ }
  return totals;
}
