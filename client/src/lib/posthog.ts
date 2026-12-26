// posthog-js is loaded lazily inside initPostHog() to keep it out of the initial bundle.
// Events fired before init are queued and flushed once the library loads.

import { attributionProperties } from "./attribution";
import { isPrivatePage, journeyProperties, rememberStaffDevice, reportablePath, scrubText } from "./journey-context";

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const DEV = import.meta.env.DEV as boolean | undefined;

const DEFAULT_HOST = "https://us.i.posthog.com";

/**
 * The configured ingest host, but only if it is actually a host.
 *
 * Production is currently running with `VITE_POSTHOG_HOST` set to the literal string
 * `VITE_POSTHOG_HOST=https://us.i.posthog.com` — the variable NAME was pasted into the value field when
 * the Vercel env var was created. Verified in the deployed bundle, not inferred.
 *
 * Every event still arrives, but only by accident: posthog-js resolves its region with an UNANCHORED
 * regex, which substring-matches the real URL sitting inside the malformed string, resolves the region
 * to `us`, and then discards api_host entirely to build its own endpoints. So the value is wrong, the
 * outcome is right, and the two are held together by an undocumented implementation detail of a third
 * party. If that regex is ever anchored, ingestion stops silently — no error, no failed request, the
 * funnel simply goes quiet.
 *
 * Validating here rather than waiting for the env var to be corrected has one decisive advantage:
 * `VITE_*` is inlined by Vite at BUILD time, so a corrected env var only takes effect on the next
 * production build anyway. This makes the app correct by construction regardless of what the variable
 * holds, and it still surfaces the misconfiguration instead of hiding it.
 */
function resolveHost(raw: string | undefined): string {
  if (!raw) return DEFAULT_HOST;
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") return trimmed;
  } catch {
    // Not a URL at all — fall through to the warning below.
  }
  // Deliberately warns in production too. A silently corrected value is how this survived unnoticed.
  console.warn(
    `[PostHog] VITE_POSTHOG_HOST is not a valid URL (${JSON.stringify(trimmed)}); falling back to ${DEFAULT_HOST}. Fix the environment variable.`,
  );
  return DEFAULT_HOST;
}

const HOST = resolveHost(import.meta.env.VITE_POSTHOG_HOST as string | undefined);

interface MinimalPostHog {
  init(key: string, options: Record<string, unknown>): void;
  capture(event: string, properties?: Record<string, unknown>, options?: Record<string, unknown>): void;
  captureException(error: unknown, properties?: Record<string, unknown>): void;
  startSessionRecording(): void;
  stopSessionRecording(): void;
}

/**
 * Text that must never be readable in a visit recording: name, phone digits, address, notes.
 * Inputs were already masked by default, but the phone digits are drawn as ordinary text and the
 * review step prints the customer's details as text, so both need an explicit rule.
 */
export const PRIVATE_TEXT_SELECTOR = '[data-clarity-mask], [data-private], [data-testid="phone-digit-slots"]';

let phInstance: MinimalPostHog | null = null;
let recordingStopped = false;
let journey: { pageChanged(path: string): void } | null = null;
let initialized = false;
let initStarted = false;

type QueuedEvent = { name: string; props: Record<string, unknown> };

/** Last line of defence: an error message can quote anything, so long numbers and e-mails are removed. */
export function scrubOutgoing<T extends { event?: string; properties?: Record<string, any> } | null>(payload: T): T {
  if (payload?.event === "$exception" && Array.isArray(payload.properties?.$exception_list)) {
    for (const item of payload.properties.$exception_list) {
      if (typeof item?.value === "string") item.value = scrubText(item.value, 300);
    }
  }
  // Addresses of private pages carry tokens and order numbers; posthog-js attaches them by itself.
  for (const key of ["$current_url", "$pathname", "$referrer", "$prev_pageview_pathname", "$session_entry_url", "$session_entry_pathname", "$session_entry_referrer"]) {
    const value = payload?.properties?.[key];
    if (typeof value !== "string" || !value) continue;
    try {
      const url = new URL(value, "https://www.aquavoiq.com");
      if (!/(^|\.)aquavoiq\.com$|^localhost$|^127\.0\.0\.1$/.test(url.hostname) || !isPrivatePage(url.pathname)) continue;
      const safe = reportablePath(url.pathname);
      payload!.properties![key] = value.startsWith("/") ? safe : `${url.origin}${safe}`;
    } catch (_) { /* "$direct" and friends */ }
  }
  return payload;
}

/** Private pages (admin, invoices, accounts, order pages) are never recorded. */
function syncRecording(path: string): void {
  if (!phInstance) return;
  const shouldStop = isPrivatePage(path);
  if (shouldStop === recordingStopped) return;
  recordingStopped = shouldStop;
  try {
    if (shouldStop) phInstance.stopSessionRecording();
    else phInstance.startSessionRecording();
  } catch (_) { /* never block UX */ }
}
const queue: QueuedEvent[] = [];

export function initPostHog(): void {
  if (initStarted || !KEY || typeof window === "undefined") return;
  initStarted = true;

  void import("posthog-js").then(({ default: posthog }) => {
    phInstance = posthog as unknown as MinimalPostHog;
    recordingStopped = isPrivatePage(window.location.pathname);
    posthog.init(KEY, {
      api_host: HOST,
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: recordingStopped,
      session_recording: { maskAllInputs: true, maskTextSelector: PRIVATE_TEXT_SELECTOR },
      before_send: scrubOutgoing,
    });
    initialized = true;
    if (DEV) console.info("[PostHog] initialized — host:", HOST);
    // Flush events that fired before init resolved
    for (const { name, props } of queue) {
      try {
        posthog.capture(name, props);
        if (DEV) console.info("[PostHog] flushed queued event:", name);
      } catch (_) { /* never block */ }
    }
    queue.length = 0;

    // Kept out of the first download: it only starts once analytics itself has loaded.
    void import("./journey-tracker").then(({ startJourneyTracker }) => {
      journey = startJourneyTracker({
        capture,
        exception: (error, props) => phCaptureException(error, props),
      });
    }).catch(() => { /* measuring is optional */ });
  });
}

export function phCaptureException(error: unknown, props: Record<string, unknown> = {}): void {
  if (!initialized || !phInstance) return;
  try {
    phInstance.captureException(error, { ...attributionProperties(), ...journeyProperties(), ...props });
  } catch (_) { /* never block UX */ }
}

function capture(name: string, props: Record<string, unknown>, urgent = false): void {
  if (DEV) console.info("[PostHog] event:", name);
  // Acquisition identity travels with EVERY event, not just the three that used to spread it by hand.
  //
  // Verified in production 2026-08-14: `aq_sid` and the `aq_*` campaign ids reached PostHog on
  // InitiateCheckout, Purchase and WhatsAppClick only. $pageview, ViewContent, AddToCart, CategoryClick,
  // Search and NotificationClicked carried none of it — which are precisely the highest-volume events
  // (768 ViewContent and 217 AddToCart in 30 days against 1 WhatsAppClick). A funnel keyed on aq_sid
  // could therefore see the conversion steps but not the steps leading to them, which is the wrong half.
  //
  // Merged here, at the single chokepoint, rather than registered as posthog super-properties: super
  // properties are captured once and go stale, and last-touch attribution legitimately changes mid-visit
  // when a campaign-bearing URL is opened in an SPA without a reload. Reading it per event is a
  // localStorage read — cheap, and always current.
  //
  // Call-site props win on conflict, so the three events that already carried these values are
  // byte-identical to before. Note this covers AQUAVO's own events; posthog-js internals ($web_vitals,
  // $snapshot) do not route through here and remain without attribution.
  let merged: Record<string, unknown> = props;
  try {
    merged = { ...attributionProperties(), ...journeyProperties(), ...props };
  } catch (_) { /* attribution must never cost us the event */ }

  if (!initialized || !phInstance) {
    queue.push({ name, props: merged });
    return;
  }
  try {
    // Sent at once when the visitor is leaving, otherwise phones drop it with the closed page.
    if (urgent) phInstance.capture(name, merged, { send_instantly: true, transport: "sendBeacon" });
    else phInstance.capture(name, merged);
  } catch (_) { /* never block UX */ }
}

export function phTrackPageView(path: string): void {
  rememberStaffDevice(path);
  syncRecording(path);
  journey?.pageChanged(path);
  // Invoice and order addresses carry a private token; report the page family only.
  if (isPrivatePage(path)) path = reportablePath(path);
  // Absolute, not a bare path. Verified in production 2026-08-14: $pageview stored `$current_url` as
  // "/products" while ViewContent and WhatsAppClick on the SAME page stored the full URL, so any filter
  // or join spanning pageviews and custom events silently mismatched, and PostHog web-analytics path
  // matching saw a different value than product analytics did.
  let absolute = path;
  try {
    if (typeof window !== "undefined") absolute = new URL(path, window.location.origin).href;
  } catch (_) { /* a malformed path is still worth a pageview */ }
  capture("$pageview", { $current_url: absolute });
}

export function phTrackViewContent(product: {
  id: number | string;
  name: string;
  category?: string;
  brand?: string;
  price: number | string;
  available: boolean;
}): void {
  capture("ViewContent", {
    product_id: product.id,
    product_name: product.name,
    category: product.category,
    brand: product.brand,
    price: Number(product.price),
    currency: "IQD",
    availability: product.available ? "in_stock" : "out_of_stock",
  });
}

export function phTrackAddToCart(product: {
  id: number | string;
  name: string;
  price: number | string;
  quantity: number;
  category?: string;
}): void {
  capture("AddToCart", {
    product_id: product.id,
    product_name: product.name,
    category: product.category,
    price: Number(product.price),
    currency: "IQD",
    quantity: product.quantity,
  });
}

/**
 * Emit an event at most once per browser session for a given key.
 *
 * The dedup lives HERE rather than at the call sites on purpose. `Purchase` is now fired from two
 * places — the checkout success path and the order-confirmation page — so that the event still lands if
 * a customer reaches confirmation directly or reloads it. Two call sites means double counting unless
 * something guarantees idempotence, and "remember to check first" is not a guarantee. A caller cannot
 * forget a rule it does not implement.
 *
 * sessionStorage backs the in-memory set so a page reload (React remount, a refresh on the success
 * screen) does not re-emit. Storage failures are swallowed: private mode must degrade to
 * possibly-double-counting, never to a thrown error inside a purchase flow.
 */
const emittedKeys = new Set<string>();

export function shouldEmitOnce(key: string): boolean {
  if (emittedKeys.has(key)) return false;
  emittedKeys.add(key);
  try {
    const storageKey = `aq_evt_once_${key}`;
    if (typeof sessionStorage !== "undefined") {
      if (sessionStorage.getItem(storageKey)) return false;
      sessionStorage.setItem(storageKey, "1");
    }
  } catch (_) { /* private mode / quota — fall back to the in-memory guard */ }
  return true;
}

/** Test seam: clears both guards. Not used by application code. */
export function __resetOnceGuardsForTests(): void {
  emittedKeys.clear();
  try {
    if (typeof sessionStorage !== "undefined") {
      for (const k of Object.keys(sessionStorage)) {
        if (k.startsWith("aq_evt_once_")) sessionStorage.removeItem(k);
      }
    }
  } catch (_) { /* ignore */ }
}

export function phTrackInitiateCheckout(data: {
  numItems: number;
  totalValue: number;
  /** Product ids only — never names entered by a customer, never contact details. */
  productIds?: string[];
  sourcePage?: string;
}): void {
  if (!shouldEmitOnce("initiate_checkout")) return;
  capture("InitiateCheckout", {
    num_items: data.numItems,
    total_value: data.totalValue,
    currency: "IQD",
    ...(data.productIds ? { product_ids: data.productIds } : {}),
    source_page: data.sourcePage ?? "checkout",
    ...attributionProperties(),
  });
}

let lastCheckoutStep = "none";

export function phTrackCheckoutStep(data: {
  step:
    | "checkout_loaded"
    | "empty_cart_redirect"
    | "customer_info_completed"
    | "order_submit_started"
    | "order_submit_failed"
    | "order_created"
    | "online_submit_started"
    | "online_submit_failed"
    | "review_opened"
    | "back_to_edit"
    | "payment_selected"
    | "terms_missing";
  numItems?: number;
  totalValue?: number;
  statusCode?: number;
  errorCode?: string;
  paymentMethod?: "cod" | "online";
}): void {
  lastCheckoutStep = data.step;
  capture("CheckoutFunnel", {
    step: data.step,
    ...(typeof data.numItems === "number" ? { num_items: data.numItems } : {}),
    ...(typeof data.totalValue === "number" ? { total_value: data.totalValue, currency: "IQD" } : {}),
    ...(typeof data.statusCode === "number" ? { status_code: data.statusCode } : {}),
    ...(data.errorCode ? { error_code: data.errorCode } : {}),
    ...(data.paymentMethod ? { payment_method: data.paymentMethod } : {}),
  });
}

export function phTrackPurchase(data: {
  orderId: number | string;
  totalValue: number;
  numItems: number;
  productIds?: string[];
  sourcePage?: string;
}): void {
  // Deduped on the ORDER, not on the session: two orders in one session must both be recorded, and one
  // order reaching this function twice must not be.
  if (!data.orderId || !shouldEmitOnce(`purchase_${data.orderId}`)) return;
  capture("Purchase", {
    order_id: data.orderId,
    total_value: data.totalValue,
    currency: "IQD",
    num_items: data.numItems,
    ...(data.productIds ? { product_ids: data.productIds } : {}),
    source_page: data.sourcePage ?? "checkout",
    ...attributionProperties(),
  });
}

export function phTrackCategoryClick(category: string): void {
  capture("CategoryClick", { category });
}

export function phTrackSearch(data: {
  queryLength: number;
  hasResults?: boolean;
}): void {
  capture("Search", {
    query_length: data.queryLength,
    has_results: data.hasResults,
  });
}

export function phTrackWhatsAppClick(data: {
  sourcePage: string;
  productId?: string;
  productName?: string;
  category?: string;
  orderNumber?: string;
  /** Length only. The prefilled text may contain anything the customer types next. */
  messageLength?: number;
}): void {
  capture("WhatsAppClick", {
    source_page: data.sourcePage,
    ...(data.productId ? { product_id: data.productId } : {}),
    ...(data.productName ? { product_name: data.productName } : {}),
    ...(data.category ? { category: data.category } : {}),
    ...(data.orderNumber ? { order_number: data.orderNumber } : {}),
    ...(typeof data.messageLength === "number" ? { message_length: data.messageLength } : {}),
    ...attributionProperties(),
  });
}

export function phTrackNotificationClicked(data: {
  type: string;
  hasTargetUrl: boolean;
  entityType?: string;
  source?: string;
}): void {
  capture("NotificationClicked", {
    notification_type: data.type,
    has_target_url: data.hasTargetUrl,
    entity_type: data.entityType,
    source: data.source ?? "notification_center",
  });
}

// ── Cart: the step where most visits are lost ───────────────────────────────

let cartOpenedAt = 0;
let messagePressedAt = 0;

export function phTrackCartOpen(data: { numItems: number; totalValue: number; payable: number; entry: string }): void {
  cartOpenedAt = Date.now();
  // The "added" message opens the cart by pressing the cart icon for the visitor.
  const entry = Date.now() - messagePressedAt < 1000 ? "added_message" : data.entry;
  capture("CartOpen", { num_items: data.numItems, total_value: data.totalValue, cart_payable: data.payable, currency: "IQD", entry });
}

export function phTrackCartBarShown(data: { numItems: number; payable: number }): void {
  capture("CartBarShown", { num_items: data.numItems, cart_payable: data.payable, currency: "IQD" });
}

export function phTrackCartClose(data: { numItems: number; totalValue: number }): void {
  capture("CartClose", { num_items: data.numItems, total_value: data.totalValue, currency: "IQD", seconds_open: secondsSince(cartOpenedAt) });
}

/** Also reports when the button was pressed but the checkout page never opened. */
export function phTrackCartCheckoutClick(data: { numItems: number; totalValue: number; payable: number; entry?: "cart" | "cart_bar" }): void {
  const props = { entry: data.entry ?? "cart", num_items: data.numItems, total_value: data.totalValue, cart_payable: data.payable, currency: "IQD", seconds_open: secondsSince(cartOpenedAt) };
  capture("CartCheckoutClick", props);
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    if (!/\/checkout\/?$/.test(window.location.pathname) && lastCheckoutStep === "none") capture("CartCheckoutNavFailed", props);
  }, 4000);
}

export function phTrackCartMessage(action: "shown" | "view_cart" | "closed"): void {
  if (action === "view_cart") messagePressedAt = Date.now();
  capture("AddedMessage", { action });
}

export function phTrackCartChange(data: { action: "remove" | "quantity"; productId: string; quantity: number }): void {
  capture("CartChange", { action: data.action, product_id: data.productId, quantity: data.quantity });
}

export function phTrackAddToCartFailed(data: { productId: string; reason: string }): void {
  capture("AddToCartFailed", { product_id: data.productId, reason: data.reason });
}

// ── Checkout details: which field, never what was written in it ─────────────

export function phTrackCheckoutFieldErrors(fields: string[]): void {
  capture("CheckoutFieldErrors", { fields, count: fields.length });
}

export function phTrackCouponResult(result: "applied" | "rejected" | "error"): void {
  capture("CouponResult", { result });
}

export function phTrackCheckoutLeft(data: { step: string; filledFields: string[]; seconds: number; reason: "navigate" | "hidden" }): void {
  // A finished order, or being sent to the payment page, is not leaving.
  if (lastCheckoutStep === "order_created" || lastCheckoutStep === "online_submit_started") return;
  capture("CheckoutLeft", {
    step: data.step, last_step: lastCheckoutStep, filled_fields: data.filledFields, filled_count: data.filledFields.length,
    seconds: data.seconds, reason: data.reason,
  }, data.reason === "hidden");
}

function secondsSince(at: number): number {
  return at ? Math.round((Date.now() - at) / 1000) : 0;
}
