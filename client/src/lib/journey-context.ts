/**
 * Where the visitor is, and how far into the visit — without saying who they are.
 *
 * Every AQUAVO event carries these fields, so one visit can be read back as an ordered story:
 * step 1 home, step 2 product, step 3 add to cart, step 4 cart opened, and so on.
 */

const SEQUENCE_KEY = "aq_visit_seq";
const VISIT_START_KEY = "aq_visit_start";
const STAFF_KEY = "aq_staff_device";

export type PageType =
  | "home" | "product_list" | "product" | "bundles" | "journey" | "guide" | "tool"
  | "checkout" | "order_confirmation" | "order_tracking" | "account" | "admin" | "invoice" | "other";

export function stripLocale(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/^\/(en|ckb|ar)(?=\/|$)/, "");
  return clean || "/";
}

export function pageTypeOf(path: string): PageType {
  const p = stripLocale(path);
  if (p === "/") return "home";
  if (p === "/products") return "product_list";
  if (p.startsWith("/products/")) return "product";
  if (p.startsWith("/bundles")) return "bundles";
  if (p.startsWith("/journey")) return "journey";
  if (p.startsWith("/guides") || p.startsWith("/blog") || p.startsWith("/temperature-guide")) return "guide";
  if (p.startsWith("/calculators") || p.startsWith("/fish-")) return "tool";
  if (p.startsWith("/checkout")) return "checkout";
  if (p.startsWith("/order-confirmation")) return "order_confirmation";
  if (p.startsWith("/order-tracking") || p.startsWith("/orders")) return "order_tracking";
  if (/^\/(profile|login|register|forgot-password|reset-password|account|auth|admin-login|returns)(\/|$)/.test(p)) return "account";
  if (p === "/admin" || p.startsWith("/admin/")) return "admin";
  if (p.startsWith("/invoice")) return "invoice";
  return "other";
}

/** Pages whose content is somebody's personal or business data: never recorded, never labelled. */
export function isPrivatePage(path: string): boolean {
  return ["admin", "invoice", "account", "order_tracking", "order_confirmation"].includes(pageTypeOf(path));
}

/**
 * Some addresses carry a private token or order number (`/invoice/<token>`, `/order-tracking/<n>`).
 * Only the page family of those is ever reported.
 */
export function reportablePath(path: string): string {
  const p = stripLocale(path);
  return isPrivatePage(p) ? `/${p.split("/")[1] ?? ""}` : p;
}

/** Removes anything shaped like a phone number, e-mail or long identifier from free text. */
export function scrubText(value: string, max = 60): string {
  return value
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/[+]?[\d٠-٩۰-۹](?:[\s().-]?[\d٠-٩۰-۹]){6,}/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Marks the owner's own devices, so his testing never counts as customer behaviour. */
export function rememberStaffDevice(path: string): void {
  const p = stripLocale(path);
  if (pageTypeOf(p) !== "admin" || p.startsWith("/admin/login")) return;
  try { localStorage.setItem(STAFF_KEY, "1"); } catch { /* storage is optional */ }
}

let memorySequence = 0;
let memoryStart = 0;

export function journeyProperties(): Record<string, unknown> {
  let sequence = ++memorySequence;
  let start = memoryStart || (memoryStart = Date.now());
  let staff = false;
  try {
    sequence = Number(sessionStorage.getItem(SEQUENCE_KEY) ?? 0) + 1;
    sessionStorage.setItem(SEQUENCE_KEY, String(sequence));
    const stored = Number(sessionStorage.getItem(VISIT_START_KEY));
    if (stored > 0) start = stored;
    else sessionStorage.setItem(VISIT_START_KEY, String(start));
    staff = localStorage.getItem(STAFF_KEY) === "1";
  } catch { /* private mode: fall back to in-memory counters */ }
  return {
    visit_step: sequence,
    visit_seconds: Math.max(0, Math.round((Date.now() - start) / 1000)),
    page_type: typeof window === "undefined" ? "other" : pageTypeOf(window.location.pathname),
    ...(staff ? { is_staff: true } : {}),
  };
}
