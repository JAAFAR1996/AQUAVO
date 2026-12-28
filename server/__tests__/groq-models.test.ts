import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GROQ_FAST_MODEL, GROQ_MAIN_MODEL, groqCompletionLimits, resolveGroqModel } from "../services/groq-models.js";

describe("Groq models", () => {
  it("replaces a retired name that still arrives from a setting", () => {
    expect(resolveGroqModel("llama-3.1-8b-instant")).toBe(GROQ_FAST_MODEL);
    expect(resolveGroqModel(" llama-3.3-70b-versatile ")).toBe(GROQ_MAIN_MODEL);
    expect(resolveGroqModel(undefined)).toBe(GROQ_FAST_MODEL);
    expect(resolveGroqModel("someone/else")).toBe("someone/else");
  });

  it("leaves room for the answer after the model's own thinking", () => {
    const limits = groqCompletionLimits(GROQ_FAST_MODEL, 80);
    expect(limits).toMatchObject({ reasoning_effort: "low", include_reasoning: false });
    expect((limits as { max_completion_tokens: number }).max_completion_tokens).toBeGreaterThan(1000);
    expect(groqCompletionLimits("someone/else", 80)).toEqual({ max_tokens: 80 });
  });

  it("keeps retired names out of every call site", () => {
    for (const dir of ["server/services", "server/routes"]) {
      for (const file of readdirSync(join(process.cwd(), dir), { recursive: true }) as string[]) {
        if (!file.endsWith(".ts") || file.endsWith("groq-models.ts")) continue;
        expect(readFileSync(join(process.cwd(), dir, file), "utf8"), file).not.toMatch(/llama-3\.[13]-|gemma2-9b/);
      }
    }
  });
});
