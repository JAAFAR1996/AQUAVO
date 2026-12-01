import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPasswordResetPath, takePasswordResetToken } from "../password-reset-token";

const token = "a1".repeat(32);

afterEach(() => { window.history.replaceState(null, "", "/"); });

describe("recovery token bootstrap", () => {
  it.each(["/reset-password", "/en/reset-password", "/ckb/reset-password/"])("recognizes %s without loading a storefront page", (path) => {
    expect(isPasswordResetPath(path)).toBe(true);
    expect(isPasswordResetPath(`${path}/unknown`)).toBe(false);
  });

  it.each([`?token=${token}`, `#token=${token}`, `?utm_source=email#token=${token}`])("takes one valid token and removes every URL parameter: %s", (suffix) => {
    window.history.replaceState({ original: "must be discarded" }, "", `/reset-password${suffix}`);
    const local = vi.spyOn(Storage.prototype, "setItem");
    expect(takePasswordResetToken()).toBe(token);
    expect(window.location.pathname).toBe("/reset-password");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("");
    expect(window.history.state).toBeNull();
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });

  it.each(["", "?token=bad", `?token=${token}&token=${token}`, `?token=${token}#token=${token}`])("rejects a missing, malformed or ambiguous token and still cleans the URL: %s", (suffix) => {
    window.history.replaceState(null, "", `/reset-password${suffix}`);
    expect(takePasswordResetToken()).toBeNull();
    expect(window.location.href).not.toContain("token=");
  });
});

describe("recovery page never initializes the inline Google tag", () => {
  const html = readFileSync("client/index.html", "utf8");
  const googleBootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  it.each(["/reset-password", "/en/reset-password", "/ckb/reset-password/"])("does not create a tag or queue a config on %s", (pathname) => {
    const appendChild = vi.fn();
    const context = { window: { location: { pathname, hostname: "www.aquavoiq.com" }, dataLayer: [] }, document: { createElement: vi.fn(), head: { appendChild } } };
    runInNewContext(googleBootstrap!, context);
    expect(context.document.createElement).not.toHaveBeenCalled();
    expect(context.window.dataLayer).toEqual([]);
    expect(appendChild).not.toHaveBeenCalled();
  });
});
