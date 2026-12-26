import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShippingProgress } from "../shipping-progress";

vi.mock("@/contexts/shipping-fee-context", () => ({ useShippingFee: () => 5000 }));

const text = (goodsTotal: number) => render(<ShippingProgress goodsTotal={goodsTotal} />).container.textContent ?? "";

describe("ShippingProgress", () => {
  it("states the fee and the rule for a small cart", () => {
    expect(text(20_000)).toMatch(/5,000.*التوصيل مجاني للطلبات فوق 100,000/);
  });
  it("tells how much is left only when it is close", () => {
    expect(text(80_000)).toMatch(/باقي أكثر من 20,000/);
    expect(text(60_000)).not.toContain("باقي");
  });
  it("does not promise free delivery at exactly the limit", () => {
    expect(text(100_000)).toContain("5,000");
  });
  it("shows no fee once delivery is free", () => {
    const shown = text(100_250);
    expect(shown).toContain("توصيل هذا الطلب مجاني");
    expect(shown).not.toContain("5,000");
  });
});
