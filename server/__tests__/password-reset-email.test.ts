import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), values: vi.fn() }));
vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(function FakeResend() { return { emails: { send: mocks.send } }; }),
}));
vi.mock("../db.js", () => ({ getDb: () => ({ insert: () => ({ values: mocks.values }) }) }));

import { sendPasswordResetEmail } from "../utils/email";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("password reset email link privacy", () => {
  it("sends a fragment token with no secret in the HTTP URL or email audit data", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_fixture_no_network");
    vi.stubEnv("SMTP_FROM", "AQUAVO <recovery@example.invalid>");
    mocks.send.mockResolvedValue({ data: { id: "fixture" }, error: null });
    mocks.values.mockResolvedValue(undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const token = "b".repeat(64);

    expect(await sendPasswordResetEmail("customer@example.invalid", token, "https://www.aquavoiq.com")).toBe(true);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    const message = mocks.send.mock.calls[0][0] as { html: string; text: string };
    const href = /href="([^"]*\/reset-password[^"]*)"/.exec(message.html)?.[1];
    expect(href).toBe(`https://www.aquavoiq.com/reset-password#token=${token}`);
    const url = new URL(href!);
    expect(url.pathname).toBe("/reset-password");
    expect(url.search).toBe("");
    expect(url.hash).toBe(`#token=${token}`);
    expect(message.text).toContain(href);
    expect(JSON.stringify(mocks.values.mock.calls)).not.toContain(token);
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  });
});
