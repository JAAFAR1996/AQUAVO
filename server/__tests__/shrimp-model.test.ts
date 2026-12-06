// Exercise the installed Groq SDK on a fake HTTP transport. No live credentials or network.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShrimpGeneration } from "../services/shrimp-model.js";

const http = vi.fn<typeof fetch>();
let modelApi: typeof import("../services/shrimp-model.js");
const message = [{ role: "user" as const, content: "ليش المي عكر؟" }];
const success = (text: string, finish = "stop") => Response.json({
    choices: [{ message: { content: text, reasoning: "private reasoning" }, finish_reason: finish }],
    usage: { total_tokens: 31 },
});
const error = (status: number, code = "test_failure", headers = {}) =>
    Response.json({ error: { message: "synthetic failure", code } }, { status, headers });
const stream = (events: unknown[]) => new Response(
    events.map(value => "data: " + JSON.stringify(value) + "\n\n").join("") + "data: [DONE]\n\n",
    { headers: { "Content-Type": "text/event-stream" } },
);
const chunk = (delta: Record<string, string>, finish_reason: string | null = null) => ({ choices: [{ delta, finish_reason }] });
const bodies = () => http.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
async function collect(isStream = false) {
    const stats: ShrimpGeneration = {};
    let text = "";
    for await (const token of modelApi.generateShrimpReply(message, isStream, stats)) text += token;
    return { text, stats };
}
beforeAll(async () => {
    vi.stubGlobal("fetch", http);
    vi.stubEnv("GROQ_API_KEY", "fixture-primary");
    vi.stubEnv("GROQ_API_KEY_2", "fixture-secondary");
    for (const id of [3, 4, 5]) vi.stubEnv("GROQ_API_KEY_" + id, "");
    vi.resetModules();
    // The shared tests install a DOM. Import the server SDK with Node's global shape.
    const browserWindow = globalThis.window;
    vi.stubGlobal("window", undefined);
    try {
        modelApi = await import("../services/shrimp-model.js");
    } finally {
        vi.stubGlobal("window", browserWindow);
    }
});
beforeEach(() => { http.mockReset(); vi.stubGlobal("fetch", http); });
afterEach(() => vi.restoreAllMocks());
afterAll(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Shrimp model transport", () => {
    it("sends a capped completion to the primary production model and surfaces only final content", async () => {
        http.mockResolvedValueOnce(success("رد الزبون"));
        expect(await collect()).toEqual({ text: "رد الزبون", stats: { model: "openai/gpt-oss-120b", tokenCount: 31 } });
        expect(bodies()).toEqual([expect.objectContaining({
            model: "openai/gpt-oss-120b", reasoning_effort: "medium", include_reasoning: false, max_completion_tokens: 2048,
        })]);
    });

    it("recovers from a rejected retired ID using the same provider and reports the model that answered", async () => {
        http.mockResolvedValueOnce(error(400, "model_decommissioned")).mockResolvedValueOnce(success("جواب"));
        expect((await collect()).stats.model).toBe("openai/gpt-oss-20b");
        expect(bodies().map(body => body.model)).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
    });

    it("can recover before a stream's first customer-visible token without exposing reasoning", async () => {
        http.mockResolvedValueOnce(error(503)).mockResolvedValueOnce(stream([
            chunk({ reasoning: "hidden" }), chunk({ content: "النص" }), chunk({}, "stop"),
        ]));
        expect(await collect(true)).toEqual({ text: "النص", stats: { model: "openai/gpt-oss-20b" } });
        expect(bodies().map(body => body.stream)).toEqual([true, true]);
    });

    it.each([400, 401, 403, 429])("respects status %s without key rotation or another model", async status => {
        http.mockResolvedValue(error(status));
        await expect(collect()).rejects.toMatchObject({ status });
        expect(http).toHaveBeenCalledTimes(1);
    });

    it("waits for a short quota reset and retries once on the same model", async () => {
        http.mockResolvedValueOnce(error(429, "rate_limit_exceeded", { "retry-after": "1" })).mockResolvedValueOnce(success("وصل"));
        const start = Date.now();
        expect((await collect()).text).toBe("وصل");
        expect(Date.now() - start).toBeGreaterThanOrEqual(990);
        expect(bodies().map(b => b.model)).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-120b"]);
    });

    it("respects explicit Retry-After on a capacity failure", async () => {
        http.mockResolvedValueOnce(error(503, "service_unavailable", { "retry-after": "4" }));
        await expect(collect(true)).rejects.toMatchObject({ status: 503 });
        expect(http).toHaveBeenCalledTimes(1);
    });

    it("limits a capacity incident to two attempts", async () => {
        http.mockImplementation(async () => error(503));
        await expect(collect()).rejects.toMatchObject({ status: 503 });
        expect(http).toHaveBeenCalledTimes(2);
    });

    it("marks a truncated stream as interrupted without replaying it", async () => {
        http.mockResolvedValueOnce(stream([chunk({ content: "نص جزئي" })]));
        const iterator = modelApi.generateShrimpReply(message, true, {});
        expect((await iterator.next()).value).toBe("نص جزئي");
        await expect(iterator.next()).rejects.toThrow("Incomplete provider stream");
        expect(http).toHaveBeenCalledTimes(1);
    });

    it("does not replace an answer after the shared deadline", async () => {
        const deadline = new AbortController();
        vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
        http.mockResolvedValueOnce(stream([chunk({ content: "جزء أول" }), chunk({ content: "جزء ثان" }), chunk({}, "stop")]));
        const iterator = modelApi.generateShrimpReply(message, true, {});
        expect((await iterator.next()).value).toBe("جزء أول");
        deadline.abort();
        await expect(iterator.next()).rejects.toBeDefined();
        expect(http).toHaveBeenCalledTimes(1);
    });

    it("does not save a length-capped JSON completion as a full reply", async () => {
        http.mockResolvedValueOnce(success("نص جزئي", "length"));
        await expect(collect()).rejects.toThrow("Incomplete provider response");
        expect(http).toHaveBeenCalledTimes(1);
    });
});
