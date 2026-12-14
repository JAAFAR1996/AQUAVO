import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureChoiceSource, choiceSource } from "@shared/product-choice-event";
import { recordProductChoice } from "../api";
import { getClientSessionId } from "../client-session";
import { isTrackingAllowed } from "../tracking-environment";
import { trackProductChoice } from "../product-choice-tracking";

vi.mock("../api", () => ({ recordProductChoice: vi.fn() }));
vi.mock("../client-session", () => ({ getClientSessionId: vi.fn() }));
vi.mock("../tracking-environment", () => ({ isTrackingAllowed: vi.fn() }));

describe("product detail choice measurement", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(isTrackingAllowed).mockReset().mockReturnValue(true);
    vi.mocked(getClientSessionId).mockReset().mockReturnValue("cs_shop");
    vi.mocked(recordProductChoice).mockReset().mockResolvedValue(true);
  });

  it("deduplicates a click but separates options, actions and products", () => {
    const events = new Set<string>();
    captureChoiceSource(" IG ");
    const choose = () => trackProductChoice(events, "prod", "M", "variant_select");
    choose();
    choose();
    trackProductChoice(events, "prod", "S", "variant_select");
    trackProductChoice(events, "prod", "M", "variant_cart_confirmed");
    trackProductChoice(events, "prod", "M", "variant_whatsapp_click");
    trackProductChoice(events, "prod", "M", "variant_resolved");
    trackProductChoice(events, "prod2", "M", "variant_select");
    expect(recordProductChoice).toHaveBeenCalledTimes(6);
    expect(recordProductChoice).toHaveBeenNthCalledWith(1, "prod", {
      action: "variant_select", variantId: "M", source: "instagram", clientSessionId: "cs_shop",
    });
  });
  it("does not leak arbitrary labels, or reuse an earlier campaign source", () => {
    captureChoiceSource("fb");
    expect(choiceSource()).toBe("facebook");
    captureChoiceSource("free-text");
    expect(choiceSource()).toBe("unknown");
    expect(JSON.stringify(sessionStorage)).not.toContain("free-text");
    captureChoiceSource("google");
    captureChoiceSource(undefined);
    expect(choiceSource()).toBe("unknown");
  });
  it("skips hidden pages, missing options, blocked tracking and unavailable storage", () => {
    const choose = () => trackProductChoice(new Set(), "prod", "M", "variant_select");
    vi.mocked(isTrackingAllowed).mockReturnValueOnce(false);
    choose();
    vi.mocked(getClientSessionId).mockReturnValueOnce("cs_unavailable");
    choose();
    trackProductChoice(new Set(), "prod", undefined, "variant_select");
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    try { choose(); } finally { hidden.mockRestore(); }
    expect(recordProductChoice).not.toHaveBeenCalled();
  });
  it("does not resend automatically or lock out a later click after failure", async () => {
    vi.mocked(recordProductChoice).mockRejectedValueOnce(new Error("offline"));
    const events = new Set<string>();
    const choose = () => trackProductChoice(events, "prod", "M", "variant_select");
    choose();
    await Promise.resolve();
    await Promise.resolve();
    expect(recordProductChoice).toHaveBeenCalledTimes(1);
    choose();
    expect(recordProductChoice).toHaveBeenCalledTimes(2);
  });
});
