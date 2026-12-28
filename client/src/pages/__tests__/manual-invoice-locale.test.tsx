import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { bootstrapI18n, i18next } from "@/i18n";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import InvoiceView from "../invoice-view";

const invoice = {
  invoiceNo: "FH-TEST", customerName: "Test", status: "sent",
  items: [{ productId: "p1", name: "Test filter — 1.5 L", variantLabel: "1.5 L", quantity: 3, unitPrice: 6498, total: 19494 }],
  total: 20000, subtotal: 19494, discount: 4500, delivery: 5000,
};
function openReceipt() {
  return render(<Router hook={memoryLocation({ path: "/invoice/test" }).hook}>
    <Route path="/invoice/:token"><InvoiceView /></Route>
  </Router>);
}

afterEach(async () => {
  vi.restoreAllMocks();
  await bootstrapI18n("ar");
});

it("renders and prints a Sorani snapshot on an Arabic storefront and retains the receipt on confirmation", async () => {
  await bootstrapI18n("ar");
  const print = vi.fn();
  vi.stubGlobal("print", print);
  vi.stubGlobal("confirm", vi.fn(() => true));
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => Response.json(url.endsWith("/confirm")
    ? { success: true, orderId: "internal-id" }
    : { success: true, data: { ...invoice, invoiceLocale: "ckb" } }));
  vi.stubGlobal("fetch", fetch);
  const { container } = openReceipt();
  expect(await screen.findByText("چاوەڕێی وەڵامی تۆین")).toBeInTheDocument();
  expect(container.querySelector("[data-aqv-receipt]")).toBeNull();
  expect(screen.getByText(invoice.customerName).closest("[lang]")).toHaveAttribute("lang", "ckb");
  expect(i18next.language).toBe("ar");
  fireEvent.click(screen.getByRole("button", { name: "چاپکردنی پسووڵە" }));
  expect(print).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "قبوڵکردنی داواکاری" }));
  expect(await screen.findByRole("link", { name: /بەدواداچوونی/ })).toHaveAttribute("href", `/ckb/order-tracking/${invoice.invoiceNo}`);
  expect(screen.getByRole("button", { name: "چاپکردنی پسووڵە" })).toBeInTheDocument();
  const printer = await screen.findByRole("region", { name: "پسووڵەی داواکاری" });
  expect(container.querySelectorAll("[data-aqv-receipt]")).toHaveLength(1);
  const paper = printer.querySelector("article")!;
  expect(paper).toHaveTextContent(invoice.invoiceNo);
  expect(paper.textContent?.match(/1\.5 L/g)).toHaveLength(1);
  expect(within(paper).getByText(/Test filter/).parentElement?.parentElement).toHaveTextContent("19,494");
  // The stored total includes six dinars of rounding.
  expect(within(paper).getByText("کۆی گشتی").parentElement).toHaveTextContent("20,000");
  expect(paper).not.toHaveTextContent(/مدفوع|الدفع عند الاستلام|پارەدراو|پارەدان لە کاتی وەرگرتن/i);
  expect(fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url)).toEqual(["/api/invoice/test/confirm"]);
  expect(print).toHaveBeenCalledOnce();
});

it("keeps the invoice open without starting the printer when acceptance fails", async () => {
  await bootstrapI18n("ar");
  const alert = vi.fn();
  const print = vi.fn();
  vi.stubGlobal("alert", alert);
  vi.stubGlobal("confirm", vi.fn(() => true));
  vi.stubGlobal("print", print);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/confirm")
    ? Response.json({ success: true, message: "تعذر تأكيد الطلب" }, { status: 503 })
    : Response.json({ success: true, data: invoice })));
  const { container } = openReceipt();
  const accept = await screen.findByRole("button", { name: "قبول الطلب" });
  fireEvent.click(accept);
  await waitFor(() => expect(alert).toHaveBeenCalledWith("تعذر تأكيد الطلب"));
  expect(accept).toBeEnabled();
  expect(container.querySelector("[data-aqv-receipt]")).toBeNull();
  expect(print).not.toHaveBeenCalled();
});

it("uses Arabic for an older invoice with no chosen language on a Kurdish storefront", async () => {
  await bootstrapI18n("ckb");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, data: { ...invoice, status: "confirmed" } })));
  const { container } = openReceipt();
  expect(await screen.findByText(invoice.customerName)).toBeInTheDocument();
  expect(screen.getByText(invoice.customerName).closest("[lang]")).toHaveAttribute("lang", "ar");
  expect(screen.getByRole("button", { name: i18next.getFixedT("ar", "orders")("order-confirmation.s74") })).toBeInTheDocument();
  expect(container.querySelector("[data-aqv-receipt]")).toBeNull();
  expect(i18next.language).toBe("ckb");
});
