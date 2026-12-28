/**
 * The one place that names Groq text models.
 *
 * Groq shut down llama-3.1-8b-instant and llama-3.3-70b-versatile on 2026-08-16.
 * The names were typed into some twenty call sites, so every AI suggestion kept
 * failing with a 404 and quietly showing its fallback text. Callers now import a
 * role; the next retirement is one edit here.
 * https://console.groq.com/docs/deprecations
 */
export const GROQ_MAIN_MODEL = "openai/gpt-oss-120b";
export const GROQ_FAST_MODEL = "openai/gpt-oss-20b";

const RETIRED: Record<string, string> = {
    "llama-3.1-8b-instant": GROQ_FAST_MODEL,
    "gemma2-9b-it": GROQ_FAST_MODEL,
    "llama-3.3-70b-versatile": GROQ_MAIN_MODEL,
};

/** A retired name can still arrive from an environment variable or stored setting. */
export function resolveGroqModel(model: string | null | undefined, fallback = GROQ_FAST_MODEL): string {
    const name = model?.trim();
    if (!name) return fallback;
    return RETIRED[name] ?? name;
}

/**
 * gpt-oss thinks before it answers, and Groq counts the thinking against the same
 * cap as the answer. Limits here were sized for models that answered directly
 * (some are 80 tokens), so without room for the thinking the reply comes back empty.
 */
const REASONING_HEADROOM = 1024;

export function groqCompletionLimits(model: string, maxTokens: number) {
    return model.startsWith("openai/gpt-oss-")
        ? {
            max_completion_tokens: maxTokens + REASONING_HEADROOM,
            reasoning_effort: "low" as const,
            include_reasoning: false,
        }
        : { max_tokens: maxTokens };
}
