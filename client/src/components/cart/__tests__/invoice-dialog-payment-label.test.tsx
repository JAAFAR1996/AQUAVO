import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { InvoiceDialog } from "../invoice-dialog";

function orderWith(paymentMethod: string | undefined, paymentStatus = "pending", status = "pending") {
  return {
    customerInfo: { name: "زبون اختبار", phone: "07700000000", address: "بغداد", notes: "" },
    items: [{ id: "line-1", name: "فلتر اختبار", price: 25000, quantity: 1 }],
    total: 30000,
    roundedTotal: 30000,
    status,
    paymentStatus,
    paymentMethod,
    orderNumber: "FH-TEST",
    orderDate: new Date("2026-12-01T06:00:00Z"),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("InvoiceDialog recorded payment evidence", () => {
  it.each(["wayl", "alqaseh"])("shows confirmed %s payment separately from the order total", (method) => {
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith(method, "paid")} />);
    expect(screen.getByText(/حالة الدفع: الدفع الإلكتروني مؤكد/)).toBeInTheDocument();
    expect(screen.getByText("إجمالي الطلب:")).toBeInTheDocument();
    expect(screen.queryByText(/تدفع نقداً|المبلغ المدفوع/)).toBeNull();
  });

  it.each(["cod", "cash_on_delivery"])("does not treat a %s delivery as documented cash receipt", (method) => {
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith(method, "pending", "delivered")} />);
    expect(screen.getByText(/طريقة الدفع: الدفع عند الاستلام/)).toBeInTheDocument();
    expect(screen.getByText("حالة الدفع: نقدا للمندوب")).toBeInTheDocument();
    expect(screen.queryByText(/التحصيل النقدي/)).toBeNull();
    expect(screen.queryByText(/مدفوع إلكترونياً|الدفع الإلكتروني مؤكد/)).toBeNull();
  });

  it("tells a cash customer how the new order is paid", () => {
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith("cash_on_delivery")} />);
    expect(screen.getByText("طريقة الدفع: الدفع عند الاستلام")).toBeInTheDocument();
    expect(screen.getByText("حالة الدفع: يدفع نقدا للمندوب عند الاستلام")).toBeInTheDocument();
    expect(screen.queryByText(/غير موثق|غير مؤكد/)).toBeNull();
  });

  it.each([
    ["pending", "pending_payment", "بانتظار تأكيد الدفع الإلكتروني"],
    ["failed", "pending_payment", "الدفع غير ناجح"],
    ["expired", "pending_payment", "انتهت مهلة الدفع"],
    ["cancelled", "cancelled", "الدفع أو الطلب ملغي"],
    ["refunded", "returned", "الدفعة مسترجعة"],
    ["partially_refunded", "delivered", "الدفعة مسترجعة جزئيا"],
    ["chargeback", "delivered", "اعتراض على الدفع — يحتاج مراجعة"],
  ])("does not show %s Wayl invoices as paid", (paymentStatus, status, label) => {
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith("wayl", paymentStatus, status)} />);
    expect(screen.getByText(`حالة الدفع: ${label}`)).toBeInTheDocument();
    expect(screen.queryByText(/مدفوع إلكترونياً|الدفع الإلكتروني مؤكد|تدفع نقداً/)).toBeNull();
  });

  it("keeps missing payment information unknown", () => {
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith(undefined)} />);
    expect(screen.getByText("طريقة الدفع: غير موثقة")).toBeInTheDocument();
    expect(screen.getByText("حالة الدفع: الدفع غير مؤكد")).toBeInTheDocument();
    expect(screen.queryByText(/الدفع عند الاستلام|الدفع الإلكتروني مؤكد/)).toBeNull();
  });

  it.each([
    ["pending", "pending_payment", "بانتظار تأكيد الدفع الإلكتروني"],
    ["refunded", "returned", "الدفعة مسترجعة"],
    ["paid", "pending", "الدفع الإلكتروني مؤكد"],
  ])("prints the same %s payment evidence and a neutral total", (paymentStatus, status, label) => {
    const write = vi.fn();
    const print = vi.fn();
    vi.spyOn(window, "open").mockReturnValue({
      document: { write, close: vi.fn() }, focus: vi.fn(), print,
    } as unknown as Window);
    render(<InvoiceDialog open onOpenChange={vi.fn()} orderData={orderWith("wayl", paymentStatus, status)} />);
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "طباعة" }));
    expect(write).toHaveBeenCalledOnce();
    const html = write.mock.calls[0][0] as string;
    expect(html).toContain("إجمالي الطلب");
    expect(html).toContain(label);
    expect(html).toContain("دفع إلكتروني عبر Wayl");
    expect(html).not.toContain("تدفع نقداً");
    expect(html).not.toContain("المبلغ المدفوع");
    if (paymentStatus !== "paid") expect(html).not.toContain("الدفع الإلكتروني مؤكد");
    vi.advanceTimersByTime(250);
    expect(print).toHaveBeenCalledOnce();
  });
});
