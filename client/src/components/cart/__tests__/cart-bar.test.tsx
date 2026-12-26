import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CartBar } from "../cart-bar";

const setup = (props: Partial<Parameters<typeof CartBar>[0]> = {}) => {
  const base = { ready: true, totalItems: 0, payable: 20000, formatPrice: (v: number) => `${v} IQD`, onOpenCart: vi.fn(), onCheckout: vi.fn(), ...props };
  const view = render(<CartBar {...base} />);
  return { ...base, update: (next: Partial<typeof base>) => view.rerender(<CartBar {...base} {...next} />) };
};

describe("CartBar", () => {
  afterEach(() => vi.useRealTimers());

  it("stays out of the way while the cart is empty", () => {
    setup();
    expect(screen.queryByTestId("cart-bar")).toBeNull();
  });

  it("confirms an add, then keeps the way to checkout on screen", () => {
    vi.useFakeTimers();
    const view = setup();
    view.update({ totalItems: 1 });
    expect(screen.getByRole("status")).toHaveTextContent("انضاف للسلة");
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByRole("status")).toHaveTextContent("القطع بالسلة: 1");
    fireEvent.click(screen.getByRole("button", { name: "كمل الطلب" }));
    expect(view.onCheckout).toHaveBeenCalledTimes(1);
  });

  it("does not tell a returning visitor that something was just added", () => {
    const view = setup({ ready: false });
    view.update({ ready: true, totalItems: 3 });
    expect(screen.getByRole("status")).toHaveTextContent("القطع بالسلة: 3");
  });

  it("shows the price including delivery", () => {
    setup({ totalItems: 2 });
    expect(screen.getByText("20000 IQD مع التوصيل")).toBeInTheDocument();
  });

  it("says so when delivery is free", () => {
    setup({ totalItems: 2, payable: 120000, freeDelivery: true });
    expect(screen.getByText("120000 IQD والتوصيل مجاني")).toBeInTheDocument();
  });

  it("leaves room for the keyboard while the visitor is typing", () => {
    setup({ totalItems: 1 });
    const input = document.body.appendChild(document.createElement("input"));
    act(() => { input.focus(); });
    expect(screen.queryByTestId("cart-bar")).toBeNull();
    input.remove();
  });
});
