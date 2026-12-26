import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomerInfoForm } from "../customer-info-form";
import { CouponSection } from "../coupon-section";

const info = { name: "", phone: "", governorate: "", address: "", notes: "" };

function setPointer(coarse: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("coarse") ? coarse : false,
    media: query,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null,
  }));
}

async function openList(setCustomerInfo = vi.fn()) {
  const user = userEvent.setup();
  render(<CustomerInfoForm customerInfo={info} setCustomerInfo={setCustomerInfo} errors={{}} isGuest={false} />);
  await user.click(document.getElementById("governorate")!);
  return { user, search: screen.getByLabelText("ابحث عن المحافظة"), setCustomerInfo };
}

describe("governorate picker on phones", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the search field at 16px so iPhone Safari does not zoom the page", async () => {
    const { search } = await openList();
    expect(search).toHaveClass("text-base");
    expect(search).not.toHaveClass("text-sm");
  });

  it("opens the list without the keyboard on touch screens only", async () => {
    setPointer(true);
    const { search } = await openList();
    expect(search).not.toHaveFocus();
  });

  it("still focuses search on desktop", async () => {
    setPointer(false);
    const { search } = await openList();
    expect(search).toHaveFocus();
  });

  it("selects a governorate with a tap", async () => {
    const { user, setCustomerInfo } = await openList();
    await user.click(screen.getByRole("option", { name: "بغداد" }));
    expect(setCustomerInfo).toHaveBeenCalledWith(expect.objectContaining({ governorate: "baghdad" }));
  });

  it("keeps the coupon field at 16px too", async () => {
    const user = userEvent.setup();
    render(<CouponSection couponCode="" setCouponCode={vi.fn()} applyCoupon={vi.fn()} couponError="" couponSuccess="" />);
    await user.click(screen.getByRole("button", { name: /عندك كود خصم؟/ }));
    expect(screen.getByLabelText("كود الخصم")).toHaveClass("text-base");
  });
});
