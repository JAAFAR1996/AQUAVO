import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOST, resolveHost } from "../posthog";

const read = (file: string) => readFileSync(resolve(__dirname, "../../../../", file), "utf8");

describe("visit recording destination", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends to the EU region when the configured value is missing or is not an address", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(resolveHost(undefined)).toBe(DEFAULT_HOST);
    expect(resolveHost("VITE_POSTHOG_HOST=https://us.i.posthog.com")).toBe("https://eu.i.posthog.com");
  });

  it("is allowed by the content security policy, for sending and for loading the recorder", () => {
    for (const file of ["vercel.json", "server/middleware/security.ts"]) {
      const policy = read(file);
      expect(policy).toMatch(/connect-src[^;"]*https:\/\/eu\.i\.posthog\.com/);
      expect(policy).toMatch(/script-src[^;"]*https:\/\/eu-assets\.i\.posthog\.com/);
      expect(policy).not.toMatch(/https:\/\/us(-assets)?\.i\.posthog\.com/);
    }
  });
});
