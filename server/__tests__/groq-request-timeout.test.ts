import { describe, expect, it } from "vitest";
import { requestTimeout } from "../services/groq-client.js";

describe("requestTimeout", () => {
  it("leaves the option out when no limit is given, because the SDK rejects undefined", () => {
    expect(requestTimeout()).toEqual({});
    expect("timeout" in requestTimeout(undefined)).toBe(false);
  });
  it("always sends a positive whole number", () => {
    expect(requestTimeout(1500.6)).toEqual({ timeout: 1501 });
    expect(requestTimeout(-3)).toEqual({ timeout: 1 });
  });
});
