import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { Order } from "@/lib/types";

const api = vi.hoisted(() => ({ order: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: api.order, isLoading: false }) }));
vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "order-evidence" }],
  useLocation: () => ["/order-confirmation/order-evidence", vi.fn()],
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/seo/meta-tags", () => ({ MetaTags: () => null }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/order-stash", () => ({ readStashedOrder: () => undefined }));
vi.mock("@/lib/tiktok-pixel", () => ({ ttqPurchase: vi.fn() }));
vi.mock("@/lib/posthog", () => ({ phTrackPurchase: vi.fn() }));
vi.mock("@/lib/meta-pixel", () => ({ metaTrackPurchase: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ trackPurchase: vi.fn() }));
vi.mock("@/components/cart/order-receipt-printer", () => ({
  OrderReceiptPrinter: ({ paymentLabel }: { paymentLabel: string }) => <p data-testid="receipt-payment">{paymentLabel}</p>,
}));

import { ProfileOrders } from "@/components/profile/profile-orders";
import OrderConfirmation from "@/pages/order-confirmation";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("invoice callers preserve recorded payment evidence", () => {
  it.each([
    ["refunded", "الدفعة مسترجعة"],
    ["disputed", "اعتراض على الدفع — يحتاج مراجعة"],
  ])("passes a %s payment record from profile history into the real invoice", (recordStatus, label) => {
    const order: Order = {
      id: "order-evidence", createdAt: "2026-12-01T06:00:00Z", total: 30000, status: "delivered",
      paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: recordStatus,
      items: [{ id: "filter", name: "فلتر اختبار", price: 25000, quantity: 1 }],
    };
    render(<ProfileOrders orders={[order]} isLoading={false} />);
    fireEvent.click(screen.getByRole("button", { name: /#order-ev/ }));
    fireEvent.click(screen.getByRole("button", { name: "عرض الفاتورة" }));
    const invoice = within(screen.getByRole("dialog"));
    expect(invoice.getByText(`حالة الدفع: ${label}`)).toBeInTheDocument();
    expect(invoice.queryByText(/الدفع الإلكتروني مؤكد|مدفوع إلكترونياً/)).toBeNull();
  });

  it.each([
    ["refunded", "الدفعة مسترجعة"],
    ["disputed", "اعتراض على الدفع — يحتاج مراجعة"],
  ])("passes a %s payment record from the confirmation API into invoice and receipt", (recordStatus, label) => {
    api.order = {
      id: "order-evidence", orderNumber: "FH-EVIDENCE", total: 30000, status: "delivered",
      paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: recordStatus,
      createdAt: "2026-12-01T06:00:00Z", shippingCost: "5000",
      items: [{ productId: "filter", productName: "فلتر اختبار", priceAtPurchase: "25000", quantity: 1 }],
    };
    render(<OrderConfirmation />);
    expect(screen.getByTestId("receipt-payment")).toHaveTextContent(label);
    expect(screen.getByRole("link", { name: "تتبع طلبك" })).toHaveAttribute("href", "/order-tracking/FH-EVIDENCE");
    expect(screen.getByTestId("receipt-payment")).not.toHaveTextContent("الدفع الإلكتروني مؤكد");
    fireEvent.click(screen.getByRole("button", { name: "طباعة الفاتورة" }));
    const invoice = within(screen.getByRole("dialog"));
    expect(invoice.getByText(`حالة الدفع: ${label}`)).toBeInTheDocument();
    expect(invoice.queryByText(/الدفع الإلكتروني مؤكد|مدفوع إلكترونياً/)).toBeNull();
  });
});
