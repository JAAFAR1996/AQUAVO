/**
 * The admin dashboard's truth-card script ships in every page's HTML.
 *
 * Its fetch and its card writes were always guarded by isAdminPage(), but its
 * MutationObserver was not: a {childList, subtree, characterData} observer on
 * document.documentElement watched the whole tree on the homepage and on every
 * product page, queueing a requestAnimationFrame per mutation that then did
 * nothing. A Lighthouse pass attributed 128ms of script bootup to this file on
 * a product page.
 *
 * These tests run the real, shipped file — not a copy — so they cannot drift
 * from what the browser executes.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

const SCRIPT = readFileSync(
  resolve(__dirname, "../../public/admin-dashboard-truth.js"),
  "utf8",
);

function runScriptAt(pathname: string) {
  window.history.replaceState({}, "", pathname);
  delete (window as unknown as Record<string, unknown>).__AQUAVO_ADMIN_TRUTH_BOOTSTRAP__;
  const observe = vi.fn();
  const disconnect = vi.fn();
  class FakeObserver {
    observe = observe;
    disconnect = disconnect;
    takeRecords = vi.fn(() => []);
    constructor(_cb: unknown) {}
  }
  vi.stubGlobal("MutationObserver", FakeObserver);
  const setInterval = vi.fn((_callback: () => void, _delay: number) => 1);
  const clearInterval = vi.fn();
  vi.stubGlobal("setInterval", setInterval);
  vi.stubGlobal("clearInterval", clearInterval);
  const fetchMock = vi.fn(async (_path: string, _options: RequestInit) => ({
    ok: true,
    json: async () => ({ success: true, data: { inventory: {}, orders: {} } }),
  }));
  vi.stubGlobal("fetch", fetchMock);
  const windowListeners = vi.spyOn(window, "addEventListener");
  const documentListeners = vi.spyOn(document, "addEventListener");
  onTestFinished(() => {
    for (const args of windowListeners.mock.calls) window.removeEventListener(...args);
    for (const args of documentListeners.mock.calls) document.removeEventListener(...args);
    windowListeners.mockRestore();
    documentListeners.mockRestore();
  });
  // eslint-disable-next-line no-new-func
  new Function(SCRIPT)();
  return { observe, disconnect, setInterval, clearInterval, fetchMock };
}

const realPushState = window.history.pushState;
const realReplaceState = window.history.replaceState;

beforeEach(() => {
  window.history.pushState = realPushState;
  window.history.replaceState = realReplaceState;
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState = realPushState;
  window.history.replaceState = realReplaceState;
});

describe("the admin truth script stays off public pages", () => {
  it("observes nothing on the homepage", () => {
    const { observe, setInterval } = runScriptAt("/");
    expect(observe).not.toHaveBeenCalled();
    expect(setInterval).not.toHaveBeenCalled();
  });

  it("observes nothing on a product page", () => {
    const { observe, setInterval, fetchMock } = runScriptAt("/products/houyi-thermostat");
    expect(observe).not.toHaveBeenCalled();
    expect(setInterval).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the admin truth script still works for admins", () => {
  it("arms the observer and the refresh timer on /admin", () => {
    const { observe, setInterval } = runScriptAt("/admin");
    expect(observe).toHaveBeenCalledTimes(1);
    expect(observe.mock.calls[0][1]).toMatchObject({ childList: true, subtree: true });
    expect(setInterval).toHaveBeenCalledTimes(1);
  });

  it("arms on a nested admin route too", () => {
    const { observe } = runScriptAt("/admin/finance");
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it("supports uppercase /ADMIN links without skipping verified dashboard counts", () => {
    const { observe, setInterval, fetchMock } = runScriptAt("/ADMIN");
    expect(observe).toHaveBeenCalledTimes(1);
    expect(setInterval).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pricing/dashboard-insights",
      expect.objectContaining({ credentials: "include", cache: "no-store" }),
    );
  });

  it("supports mixed-case nested admin routes", () => {
    const { observe } = runScriptAt("/Admin/orders");
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it("arms when the client router pushes into /admin without a reload", () => {
    // The regression this guards: /admin is a wouter route, so a link into it
    // never reloads. Before, the always-on observer noticed incidentally.
    const { observe } = runScriptAt("/");
    expect(observe).not.toHaveBeenCalled();

    window.history.pushState({}, "", "/admin");
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it("stops on the storefront and starts a single timer when the admin returns", () => {
    const { observe, disconnect, setInterval, clearInterval, fetchMock } = runScriptAt("/admin");
    const firstRequest = fetchMock.mock.calls[0][1].signal;
    window.history.pushState({}, "", "/products");
    expect(firstRequest?.aborted).toBe(true);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(clearInterval).toHaveBeenCalledWith(1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    window.history.replaceState({}, "", "/admin/orders");
    expect(observe).toHaveBeenCalledTimes(2);
    expect(setInterval).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps a hidden dashboard idle and refreshes once when it becomes visible", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    onTestFinished(() => hidden.mockRestore());
    const { observe, disconnect, setInterval, clearInterval, fetchMock } = runScriptAt("/admin");
    expect(observe).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fetchMock).toHaveBeenCalledOnce();
    const tick = setInterval.mock.calls[0][0];
    tick();
    expect(fetchMock).toHaveBeenCalledOnce(); // Initial fetch is still in flight.

    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(disconnect).toHaveBeenCalledOnce();
    expect(clearInterval).toHaveBeenCalledWith(1);
    tick(); // Even an already queued callback skips the hidden page.
    expect(fetchMock).toHaveBeenCalledOnce();

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(setInterval).toHaveBeenCalledTimes(2);
  });

  it("returns whatever the real pushState returns and does not swallow it", () => {
    runScriptAt("/");
    expect(() => window.history.pushState({}, "", "/products")).not.toThrow();
    expect(window.location.pathname).toBe("/products");
  });
});
