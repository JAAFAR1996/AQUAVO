// Synthetic visitor only. Every call uses the same public JSON route as the existing smoke check.
export async function askShrimp(origin, locale, history, question) {
    const response = await fetch(new URL("/api/ai/chat", origin), {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Locale": locale, Origin: origin },
        body: JSON.stringify({ message: question, history }),
        signal: AbortSignal.timeout(55_000),
    });
    if (!response.ok) throw new Error(`Chat returned HTTP ${response.status}`);
    const { success, data } = await response.json();
    if (!success || !data?.response || !Array.isArray(data.products)) {
        throw new Error("Incomplete chat response");
    }
    history.push({ role: "user", content: question }, { role: "assistant", content: data.response });
    return data;
}
