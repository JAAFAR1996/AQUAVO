import { describe, expect, it } from "vitest";
import { normalizeOrderNumber, orderTrackingPath } from "./order-number.js";

describe("order numbers as customers type them", () => {
  it.each([
    "FH-261227-DB5247F7", "fh-261227-db5247f7", " FH 261227 DB5247F7 ", "#FH-261227-DB5247F7", "261227-db5247f7",
    "fh261227db5247f7", "FH–261227–DB5247F7", "FH-٢٦١٢٢٧-DB٥٢٤٧F٧", "FH-\u2066261227\u2069-DB5247F7",
  ])("finds the order from %j", (typed) => expect(normalizeOrderNumber(typed)).toBe("FH-261227-DB5247F7"));

  it("reads O as zero and I or L as one", () => {
    expect(normalizeOrderNumber("fh-26o816-l318OF3i")).toBe("FH-260816-13180F31");
  });

  it("leaves other identifiers untouched", () => {
    expect(normalizeOrderNumber(" 24301b33-5520-41c1-8cb4-fc6fbc0f06ef ")).toBe("24301b33-5520-41c1-8cb4-fc6fbc0f06ef");
    expect(normalizeOrderNumber("fh-260512-0001")).toBe("FH-260512-0001");
    expect(normalizeOrderNumber("FW-241224-0001")).toBe("FW-241224-0001");
  });

  it("links straight to the order when its number is known", () => {
    expect(orderTrackingPath("FH-261227-DB5247F7")).toBe("/order-tracking/FH-261227-DB5247F7");
    expect(orderTrackingPath(undefined)).toBe("/order-tracking");
  });
});
