/**
 * Reads what happens on the page: taps, taps that do nothing, repeated angry taps, scroll depth, time,
 * form fields, unwanted iPhone zoom, broken images, slow or failing requests and page speed.
 *
 * Rules that must hold:
 *  - never the CONTENT of a field, only that it was visited and whether it ended up filled;
 *  - no visible text from checkout or private pages, only the control's technical name;
 *  - listeners are passive and every handler is guarded: measuring must never affect buying.
 */
import { isPrivatePage, pageTypeOf, reportablePath, scrubText } from "./journey-context";

export interface JourneySink {
  capture(event: string, props: Record<string, unknown>, urgent?: boolean): void;
  exception(error: unknown, props: Record<string, unknown>): void;
}

const INTERACTIVE = "button,a,summary,label,select,input,textarea,[role=button],[role=option],[role=radio],[role=checkbox],[role=tab],[role=menuitem],[role=combobox]";
const HIDDEN_TEXT = "[data-clarity-mask],[data-private],.ph-no-capture,.ph-mask";
const DEAD_TAP_MS = 1500;
const MAX_PROBLEMS_PER_PAGE = 10;

/** A stable, non-personal name for a control. */
export function describeControl(element: Element, path: string): Record<string, unknown> {
  const type = pageTypeOf(path);
  const role = element.getAttribute("role") ?? element.tagName.toLowerCase();
  const out: Record<string, unknown> = { control: role };
  const named = element.closest("[data-track]")?.getAttribute("data-track");
  if (named) out.name = named;
  else if (element.id && !/^(radix|gov-opt)|\d{3,}|:/.test(element.id)) out.name = element.id;

  if (element instanceof HTMLAnchorElement && element.href) {
    try {
      const url = new URL(element.href, window.location.origin);
      out.leads_to = url.origin === window.location.origin
        ? reportablePath(url.pathname)
        : /^(tel|mailto):$/.test(url.protocol) ? url.protocol.slice(0, -1) : url.hostname;
    } catch { /* an unusable href is still a tap */ }
  }

  // Checkout and private pages: technical names only. A governorate or a saved name is personal.
  const textAllowed = type !== "checkout" && !isPrivatePage(path)
    && !element.closest(HIDDEN_TEXT) && !element.querySelector(HIDDEN_TEXT)
    && !(typeof out.leads_to === "string" && isPrivatePage(out.leads_to))
    && !/^(input|textarea|select)$/i.test(element.tagName);
  if (textAllowed) {
    const label = scrubText(element.getAttribute("aria-label") || element.textContent || "");
    if (label) out.label = label;
  }
  return out;
}

function templatedApiPath(name: string): string | null {
  try {
    const url = new URL(name, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return null;
    return url.pathname.split("/").map((part, i) => (i > 2 && /\d|.{25,}/.test(part) ? ":id" : part)).join("/");
  } catch { return null; }
}

/** `acceptSynthetic` is a test seam: in the shop, clicks made by our own code are not a visitor's taps. */
export function startJourneyTracker(sink: JourneySink, { acceptSynthetic = false } = {}): { pageChanged(path: string): void; stop(): void } {
  const cleanups: Array<() => void> = [];
  const guard = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => { try { fn(...args); } catch { /* never block UX */ } };
  const on = (target: EventTarget, type: string, fn: (event: any) => void, options: AddEventListenerOptions = {}) => {
    const handler = guard(fn);
    const opts = { passive: true, ...options };
    target.addEventListener(type, handler, opts);
    cleanups.push(() => target.removeEventListener(type, handler, opts));
  };
  const here = () => window.location.pathname;

  // ── Page visit: visible time, depth, taps ────────────────────────────────
  let pagePath = here();
  let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  let visibleMs = 0;
  let maxDepth = 0;
  let taps = 0;
  let problems = 0;
  let zoomReported = false;
  const brokenImages = new Set<string>();

  const readDepth = () => {
    const full = document.documentElement.scrollHeight;
    if (full > 0) maxDepth = Math.max(maxDepth, Math.min(100, Math.round(((window.scrollY + window.innerHeight) / full) * 100)));
  };
  const reportPage = (reason: "navigate" | "hidden") => {
    if (visibleSince) { visibleMs += Date.now() - visibleSince; visibleSince = 0; }
    const seconds = Math.round(visibleMs / 1000);
    if (seconds < 1 && taps === 0) return;
    sink.capture("PageLeave", {
      left_page: reportablePath(pagePath), left_page_type: pageTypeOf(pagePath),
      visible_seconds: seconds, scroll_depth: maxDepth, taps, reason,
    }, reason === "hidden");
  };
  const resetPage = (path: string) => {
    pagePath = path; visibleMs = 0; maxDepth = 0; taps = 0; problems = 0; zoomReported = false;
    visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  };
  let scrollQueued = false;
  on(window, "scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; readDepth(); });
  });

  // ── Taps ─────────────────────────────────────────────────────────────────
  let burst: Array<{ x: number; y: number; at: number }> = [];
  let burstReported = 0;
  const watchForResponse = (details: Record<string, unknown>) => {
    const url = window.location.href, y = window.scrollY, focus = document.activeElement;
    let answered = false;
    const observer = new MutationObserver(() => { answered = true; observer.disconnect(); });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
    setTimeout(guard(() => {
      observer.disconnect();
      if (answered || window.location.href !== url || Math.abs(window.scrollY - y) > 4
        || document.activeElement !== focus || document.visibilityState !== "visible") return;
      sink.capture("DeadTap", details);
    }), DEAD_TAP_MS);
  };
  on(document, "click", (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || (!event.isTrusted && !acceptSynthetic)) return;
    taps += 1;
    const element = target.closest(INTERACTIVE);
    const path = here();
    const details = element ? describeControl(element, path) : { control: "none" };
    const keyboard = event.clientX === 0 && event.clientY === 0;

    if (!keyboard) {
      const now = Date.now();
      burst = [...burst.filter((t) => now - t.at < 1000 && Math.hypot(t.x - event.clientX, t.y - event.clientY) < 30), { x: event.clientX, y: event.clientY, at: now }];
      // Quantity +/- is meant to be tapped quickly.
      if (burst.length >= 3 && now - burstReported > 3000 && !target.closest('[role="group"]')) {
        burstReported = now;
        sink.capture("RageTap", { ...details, taps_in_a_second: burst.length });
      }
    }
    if (!element) return;
    sink.capture("Tap", details);
    const external = element instanceof HTMLAnchorElement && typeof details.leads_to === "string" && !details.leads_to.startsWith("/");
    if (!external && !/^(input|textarea|select|label)$/i.test(element.tagName)) watchForResponse(details);
  }, { capture: true });
  // A disabled button swallows the click entirely; pointerup still tells us somebody wanted it.
  on(document, "pointerup", (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.childElementCount > 30) return;
    const disabled = target.closest("button:disabled") ?? Array.from(target.querySelectorAll("button:disabled")).find((button) => {
      const box = button.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    });
    if (disabled) sink.capture("DisabledTap", describeControl(disabled, here()));
  }, { capture: true });

  // ── Form fields (never their content) ────────────────────────────────────
  const fieldVisits = new Map<string, number>();
  let focusedAt = 0;
  const fieldName = (target: EventTarget | null) => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return null;
    if (target instanceof HTMLInputElement && /^(password|hidden|checkbox|radio|button|submit)$/.test(target.type)) return null;
    if (pageTypeOf(here()) === "admin") return null;
    return target.getAttribute("data-track") || target.id || target.name || target.type;
  };
  on(document, "focusin", (event: FocusEvent) => {
    const name = fieldName(event.target);
    if (!name) return;
    focusedAt = Date.now();
    const visits = (fieldVisits.get(name) ?? 0) + 1;
    fieldVisits.set(name, visits);
    sink.capture("FormField", { field: name, action: "enter", visits });
  });
  on(document, "focusout", (event: FocusEvent) => {
    const name = fieldName(event.target);
    if (!name || !focusedAt) return;
    const filled = (event.target as HTMLInputElement).value.trim().length > 0;
    sink.capture("FormField", { field: name, action: "leave", filled, seconds: Math.round((Date.now() - focusedAt) / 1000) });
  });

  // ── iPhone zooming into a field and leaving the page oversized ───────────
  const viewport = window.visualViewport;
  if (viewport) on(viewport, "resize", () => {
    if (zoomReported || viewport.scale < 1.05 || !focusedAt || Date.now() - focusedAt > 1500) return;
    zoomReported = true;
    sink.capture("UnwantedZoom", { field: fieldName(document.activeElement) ?? "unknown", scale: Math.round(viewport.scale * 100) / 100 });
  });

  // ── Problems ─────────────────────────────────────────────────────────────
  const underLimit = () => (problems += 1) <= MAX_PROBLEMS_PER_PAGE;
  on(window, "error", (event: ErrorEvent) => {
    const target = event.target;
    if (target instanceof HTMLImageElement) {
      let source = "unknown";
      try { const url = new URL(target.currentSrc || target.src); source = `${url.hostname}${url.pathname}`.slice(0, 160); } catch { /* keep unknown */ }
      if (brokenImages.has(source) || !underLimit()) return;
      brokenImages.add(source);
      sink.capture("ImageBroken", { source });
      return;
    }
    // "Script error." comes from other people's scripts and carries nothing usable.
    if (!event.message || /^Script error\.?$|ResizeObserver loop/.test(event.message)) return;
    if (underLimit()) sink.exception(event.error ?? new Error(event.message), { problem: "page_error" });
  }, { capture: true });
  on(window, "unhandledrejection", (event: PromiseRejectionEvent) => {
    if ((event.reason as { name?: string } | null)?.name === "AbortError") return;
    if (underLimit()) sink.exception(event.reason instanceof Error ? event.reason : new Error(scrubText(String(event.reason), 200)), { problem: "failed_promise" });
  });
  on(window, "offline", () => sink.capture("ConnectionLost", {}));

  const observe = (type: string, handler: (entries: PerformanceEntryList) => void) => {
    try {
      const observer = new PerformanceObserver(guard((list: PerformanceObserverEntryList) => handler(list.getEntries())));
      observer.observe({ type, buffered: true } as PerformanceObserverInit);
      cleanups.push(() => observer.disconnect());
    } catch { /* not supported by this browser */ }
  };
  observe("resource", (entries) => {
    for (const entry of entries as PerformanceResourceTiming[]) {
      const path = templatedApiPath(entry.name);
      if (!path || path.startsWith("/api/analytics") || path.startsWith("/api/admin")) continue;
      const status = (entry as PerformanceResourceTiming & { responseStatus?: number }).responseStatus ?? 0;
      const failed = status >= 400 && !(status === 401 && path === "/api/user");
      const slow = entry.duration > 4000;
      if ((failed || slow) && underLimit()) {
        sink.capture("ApiProblem", { path, ...(status ? { status_code: status } : {}), ms: Math.round(entry.duration), kind: failed ? "failed" : "slow" });
      }
    }
  });
  let largestPaint = 0;
  observe("largest-contentful-paint", (entries) => { largestPaint = entries[entries.length - 1]?.startTime ?? largestPaint; });
  let speedReported = false;
  const reportSpeed = () => {
    if (speedReported) return;
    const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!nav?.loadEventEnd) return;
    speedReported = true;
    const connection = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
    sink.capture("PageSpeed", {
      entry_page: reportablePath(pagePath), first_byte_ms: Math.round(nav.responseStart), loaded_ms: Math.round(nav.loadEventEnd),
      ...(largestPaint ? { main_content_ms: Math.round(largestPaint) } : {}), ...(connection ? { connection } : {}),
    });
  };
  const speedTimer = setTimeout(guard(reportSpeed), 6000);
  cleanups.push(() => clearTimeout(speedTimer));

  on(document, "visibilitychange", () => {
    if (document.visibilityState === "hidden") { readDepth(); reportSpeed(); reportPage("hidden"); }
    else visibleSince = Date.now();
  });
  readDepth();

  return {
    pageChanged: guard((path: string) => {
      if (path === pagePath) return;
      reportPage("navigate");
      resetPage(path);
      requestAnimationFrame(readDepth);
    }),
    stop: () => { cleanups.forEach((fn) => fn()); },
  };
}
