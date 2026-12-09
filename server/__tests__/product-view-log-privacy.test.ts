import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { productInteractions, productViews } from "../../shared/schema.js";
import { analyticsTracker } from "../services/analytics-tracker.js";

const { insert, values } = vi.hoisted(() => {
  const values = vi.fn();
  return { values, insert: vi.fn(() => ({ values })) };
});
vi.mock("../db.js", () => ({ getDb: () => ({ insert }) }));

const view = { productId: "test-product", sessionId: "cs_test_only" };

describe("product view logging", () => {
  beforeEach(() => {
    insert.mockClear();
    values.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps the analytics session on both stored rows without logging the view", async () => {
    await analyticsTracker.trackProductView(view);
    expect(insert).toHaveBeenNthCalledWith(1, productInteractions);
    expect(insert).toHaveBeenNthCalledWith(2, productViews);
    expect(values).toHaveBeenNthCalledWith(1, expect.objectContaining({ ...view, interactionType: "view" }));
    expect(values).toHaveBeenNthCalledWith(2, expect.objectContaining(view));
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it.each([
    { failedInsert: 1, operation: "insert_product_interaction" },
    { failedInsert: 2, operation: "insert_product_view" },
  ])("reports $operation without logging query parameters", async ({ failedInsert, operation }) => {
    if (failedInsert === 2) values.mockResolvedValueOnce(undefined);
    values.mockRejectedValueOnce(new Error(`Bound parameters: ${view.sessionId}`));
    await expect(analyticsTracker.trackProductView(view)).resolves.toBeUndefined();
    expect(values).toHaveBeenCalledTimes(failedInsert);
    expect(console.error).toHaveBeenCalledExactlyOnceWith("[Analytics] Error tracking product view", { operation });
    expect(console.log).not.toHaveBeenCalled();
  });
});
