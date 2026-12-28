/**
 * Vercel suspends a function the moment its response is sent. Work that was only
 * started, not awaited, then sits frozen until some later request wakes the
 * instance: on 2026-12-28 a new-order Telegram alert started at 02:04, was frozen,
 * and "timed out" at 02:09 when the next visitor arrived.
 *
 * `waitUntil` on Vercel's request context keeps the instance running until the
 * promise settles, without delaying the customer's response. This is the same hook
 * `@vercel/functions` reads. Off Vercel the process stays alive by itself.
 *
 * Returns false when nothing will keep the work alive, so the caller can wait for it.
 */
const REQUEST_CONTEXT = Symbol.for("@vercel/request-context");

type RequestContext = { get?: () => { waitUntil?: (work: Promise<unknown>) => void } | undefined };

export function keepAliveUntil(work: Promise<unknown>): boolean {
    if (!process.env.VERCEL) return true;
    try {
        const context = (globalThis as Record<symbol, unknown>)[REQUEST_CONTEXT] as RequestContext | undefined;
        const current = context?.get?.();
        if (typeof current?.waitUntil !== "function") return false;
        current.waitUntil(work);
        return true;
    } catch {
        return false;
    }
}

/** Start work that must finish even though the response does not depend on it. Never throws. */
export async function finishAfterResponse(work: Promise<unknown>, maxWaitMs = 4_000): Promise<void> {
    const settled = work.then(() => undefined, () => undefined);
    if (keepAliveUntil(settled)) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([
        settled,
        new Promise<void>((resolve) => { timer = setTimeout(resolve, maxWaitMs); }),
    ]);
    clearTimeout(timer);
}
