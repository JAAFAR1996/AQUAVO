import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPrivatePage, journeyProperties, pageTypeOf, rememberStaffDevice, reportablePath, scrubText } from "../journey-context";
import { describeControl, startJourneyTracker } from "../journey-tracker";
import { scrubOutgoing } from "../posthog";

const html = (markup: string) => { document.body.innerHTML = markup; };
const go = (path: string) => window.history.replaceState(null, "", path);

describe("journey context", () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

  it("numbers every step of a visit in order", () => {
    expect([1, 2, 3].map(() => journeyProperties().visit_step)).toEqual([1, 2, 3]);
  });
  it("recognises pages in every language", () => {
    expect(pageTypeOf("/en/products")).toBe("product_list");
    expect(pageTypeOf("/ckb/checkout")).toBe("checkout");
    expect(pageTypeOf("/products/heater")).toBe("product");
  });
  it("never reports invoice tokens or order numbers", () => {
    expect(reportablePath("/invoice/abc123secret")).toBe("/invoice");
    expect(reportablePath("/order-confirmation/9f-88")).toBe("/order-confirmation");
    const sent = scrubOutgoing({ event: "$pageview", properties: { $current_url: "https://www.aquavoiq.com/invoice/abc?x=1", $pathname: "/invoice/abc", $referrer: "$direct" } });
    expect(sent.properties).toEqual({ $current_url: "https://www.aquavoiq.com/invoice", $pathname: "/invoice", $referrer: "$direct" });
  });
  it("removes phone numbers and e-mails from free text", () => {
    expect(scrubText("call 0780 000 0000 now")).toBe("call [number] now");
    expect(scrubText("رقم ٠٧٨٠٠٠٠٠٠٠٠")).toBe("رقم [number]");
    expect(scrubText("a@b.co")).toBe("[email]");
    expect(scrubText("15,000 د.ع")).toBe("15,000 د.ع");
  });
  it("marks a device as staff only after the admin panel opens, not the login page", () => {
    rememberStaffDevice("/admin/login");
    expect(journeyProperties().is_staff).toBeUndefined();
    rememberStaffDevice("/admin");
    expect(journeyProperties().is_staff).toBe(true);
  });
  it("treats admin, invoices, accounts and order pages as private", () => {
    expect(["/admin", "/invoice/x", "/profile", "/order-tracking", "/login"].every(isPrivatePage)).toBe(true);
    expect(["/", "/products", "/checkout"].some(isPrivatePage)).toBe(false);
  });
});

describe("control descriptions", () => {
  it("keeps the label on shop pages", () => {
    html('<button>أضف للسلة</button>');
    expect(describeControl(document.querySelector("button")!, "/products")).toMatchObject({ label: "أضف للسلة" });
  });
  it("never includes text from checkout, private pages or hidden areas", () => {
    html('<li role="option" id="gov-opt-basra">البصرة</li><div data-clarity-mask="True"><button>زبون</button></div>');
    expect(describeControl(document.querySelector("li")!, "/checkout")).toEqual({ control: "option" });
    expect(describeControl(document.querySelector("li")!, "/profile")).toEqual({ control: "option" });
    expect(describeControl(document.querySelector("button")!, "/")).toEqual({ control: "button" });
  });
});

describe("page tracker", () => {
  const capture = vi.fn();
  const exception = vi.fn();
  let tracker: ReturnType<typeof startJourneyTracker>;
  const events = (name: string) => capture.mock.calls.filter(([event]) => event === name).map(([, props]) => props);
  beforeEach(() => { vi.useFakeTimers(); capture.mockReset(); exception.mockReset(); go("/checkout"); tracker = startJourneyTracker({ capture, exception }, { acceptSynthetic: true }); });
  afterEach(() => { tracker.stop(); vi.useRealTimers(); go("/"); });

  it("records that a field was filled, never what was written", () => {
    html('<input id="phone" type="tel">');
    const input = document.querySelector("input")!;
    input.focus();
    input.value = "07800000000";
    input.blur();
    expect(events("FormField")).toEqual([
      { field: "phone", action: "enter", visits: 1 },
      { field: "phone", action: "leave", filled: true, seconds: 0 },
    ]);
    expect(JSON.stringify(capture.mock.calls)).not.toContain("0780");
  });
  it("reports a tap that changes nothing", async () => {
    html("<button id='stuck'>x</button>");
    document.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 }));
    await vi.advanceTimersByTimeAsync(1600);
    expect(events("DeadTap")).toEqual([{ control: "button", name: "stuck" }]);
  });
  it("does not call a working button dead", async () => {
    html("<button id='works'>x</button><p></p>");
    document.querySelector("button")!.addEventListener("click", () => { document.querySelector("p")!.textContent = "تم"; });
    document.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 }));
    await vi.advanceTimersByTimeAsync(1600);
    expect(events("DeadTap")).toEqual([]);
  });
  it("reports repeated angry taps once, but not quantity buttons", () => {
    html("<button id='a'>x</button><div role='group'><button id='plus'>+</button></div>");
    const hit = (id: string, n: number, x: number) => { for (let i = 0; i < n; i++) document.getElementById(id)!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: 9 })); };
    hit("a", 5, 10); hit("plus", 6, 200);
    expect(events("RageTap")).toHaveLength(1);
  });
  it("closes a page visit with time and taps when moving on", () => {
    vi.advanceTimersByTime(4000);
    tracker.pageChanged("/products");
    expect(events("PageLeave")[0]).toMatchObject({ left_page: "/checkout", visible_seconds: 4, reason: "navigate" });
  });
  it("forwards page errors and ignores other people's script noise", () => {
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    window.dispatchEvent(new ErrorEvent("error", { message: "boom", error: new Error("boom") }));
    expect(exception).toHaveBeenCalledTimes(1);
  });
});
