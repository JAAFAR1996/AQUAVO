import { afterEach, describe, expect, it, vi } from "vitest";
import { finishAfterResponse } from "../utils/after-response.js";

const CONTEXT = Symbol.for("@vercel/request-context");
const host = globalThis as Record<symbol, unknown>;

afterEach(() => {
  delete host[CONTEXT];
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("finishAfterResponse", () => {
  it("hands the work to Vercel and does not delay the response", async () => {
    vi.stubEnv("VERCEL", "1");
    const waitUntil = vi.fn();
    host[CONTEXT] = { get: () => ({ waitUntil }) };
    await finishAfterResponse(new Promise(() => {}));
    expect(waitUntil).toHaveBeenCalledOnce();
  });

  it("waits for the work when Vercel gives no way to keep it alive, but only up to the limit", async () => {
    vi.stubEnv("VERCEL", "1");
    let sent = false;
    await finishAfterResponse(new Promise<void>((resolve) => setTimeout(() => { sent = true; resolve(); }, 20)));
    expect(sent).toBe(true);

    vi.useFakeTimers();
    const stuck = finishAfterResponse(new Promise(() => {}), 4_000);
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(stuck).resolves.toBeUndefined();
  });

  it("never lets a failure reach the customer's response", async () => {
    vi.stubEnv("VERCEL", "1");
    await expect(finishAfterResponse(Promise.reject(new Error("telegram")))).resolves.toBeUndefined();
  });
});
