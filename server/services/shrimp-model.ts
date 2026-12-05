import { groqClient, type ChatMessage } from "./groq-client.js";

// Groq's production replacement for the legacy Llama 70B storefront model.
export const SHRIMP_MODEL = "openai/gpt-oss-120b";
const fallbackModel = "openai/gpt-oss-20b";
const budgetMs = 30_000;

export interface ShrimpGeneration {
    model?: string;
    tokenCount?: number;
}

function canTryAnotherModel(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const { status, error: body, headers } = error as {
        status?: number;
        error?: { code?: string; error?: { code?: string } };
        headers?: Headers;
    };
    // Respect a requested cooldown. Organization quotas apply across API keys.
    if (headers?.get?.("retry-after")) return false;
    if (status === 502 || status === 503) return true;
    const code = body?.error?.code ?? body?.code;
    return (status === 400 || status === 404) && (code === "model_decommissioned" || code === "model_not_found");
}

export async function* generateShrimpReply(messages: ChatMessage[], stream: boolean, generation: ShrimpGeneration) {
    const signal = AbortSignal.timeout(budgetMs);
    const deadline = Date.now() + budgetMs;
    let emitted = false;
    for (const model of [SHRIMP_MODEL, fallbackModel]) {
        signal.throwIfAborted();
        generation.model = model;
        const options = {
            // Groq counts reasoning and the customer-visible answer against this same cap.
            model, temperature: 0.35, maxTokens: 2048,
            reasoning: { reasoning_effort: "medium" as const, include_reasoning: false },
            request: { signal, maxRetries: 0 },
            timeoutMs: Math.max(1, deadline - Date.now()),
            requireStop: true,
        };
        try {
            if (stream) {
                for await (const delta of groqClient.chatStream(messages, options)) {
                    signal.throwIfAborted();
                    if (delta) {
                        emitted = true;
                        yield delta;
                    }
                }
            } else {
                const response = await groqClient.chat(messages, options);
                signal.throwIfAborted();
                generation.tokenCount = response.usage?.total_tokens;
                const content = response.choices[0]?.message?.content;
                if (content?.trim()) yield content;
            }
            signal.throwIfAborted();
            return;
        } catch (error) {
            if (emitted || signal.aborted || model === fallbackModel || !canTryAnotherModel(error)) throw error;
        }
    }
}
