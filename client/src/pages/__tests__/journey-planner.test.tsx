import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import JourneyPlannerPage from "../journey-planner";
import type { Product } from "@/types";

vi.mock("wouter", () => ({
  useLocation: () => ["/journey", vi.fn()],
  Link: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

window.HTMLElement.prototype.scrollIntoView = vi.fn();

const addItems = vi.fn(async (list: Product[]) => list.length);
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ addItems }) }));

const openWhatsApp = vi.fn();
vi.mock("@/lib/whatsapp", () => ({ openWhatsApp: (ctx: unknown) => openWhatsApp(ctx) }));

const base = { brand: "", rating: 0, reviewCount: 0, thumbnail: "", images: [] };
const catalog = [
  {
    ...base,
    id: "tank",
    slug: "tank",
    name: "حوض زجاج",
    category: "أحواض",
    price: 50000,
    stock: 3,
    hasVariants: true,
    variants: [
      { id: "t40", label: "40×23×25 سم", price: 37500, stock: 0 },
      { id: "t60", label: "60×30×35 سم", price: 59900, stock: 2 },
    ],
  },
  {
    ...base,
    id: "heater",
    slug: "heater",
    name: "سخان | 50 / 100 واط",
    category: "التحكم بالحرارة",
    price: 15000,
    stock: 5,
    hasVariants: true,
    variants: [
      { id: "h50", label: "50 واط", price: 15000, stock: 3 },
      { id: "h100", label: "100 واط", price: 16000, stock: 3 },
    ],
  },
  { ...base, id: "cond", slug: "cond", name: "معالج مياه 500 مل", category: "معالجة المياه", price: 10000, stock: 4 },
] as unknown as Product[];

vi.mock("@/lib/api", () => ({ fetchProducts: vi.fn(async () => ({ products: catalog })) }));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <JourneyPlannerPage />
    </QueryClientProvider>,
  );
}

describe("tank planner page", () => {
  beforeEach(() => {
    localStorage.clear();
    addItems.mockClear();
    openWhatsApp.mockClear();
  });

  it("walks the four steps and adds the in-stock plan to the cart", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("جهّز حوضك");

    // الخطوة 1: أريد حوض من الموقع — المقاس غير المتوفر ما يمشي
    fireEvent.click(screen.getByRole("button", { name: /أريد حوض من AQUAVO/ }));
    const tank60 = await screen.findByRole("button", { name: /60×30×35/ });
    fireEvent.click(tank60);
    fireEvent.click(screen.getAllByRole("button", { name: /التالي/ })[0]!);

    // الخطوة 2: النوع
    fireEvent.click(await screen.findByRole("button", { name: /أسماك مجتمع/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /التالي/ })[0]!);

    // الخطوة 3: غرفة باردة
    fireEvent.click(await screen.findByRole("button", { name: /باردة/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /شوف خطتك/ })[0]!);

    // الخطوة 4: الخطة — الحوض + سخان 100 واط (80 واط مطلوبة) + معالج
    await screen.findByText(/— 100 واط/);
    expect(screen.getAllByText("غير متوفر هسه").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: /أضف الكل للسلة/ })[0]!);
    await waitFor(() => expect(addItems).toHaveBeenCalledTimes(1));
    const added = addItems.mock.calls[0]![0] as Array<Product & { _variantId?: string }>;
    expect(added.map((p) => p._variantId ?? p.id).sort()).toEqual(["cond", "h100", "t60"]);
  });

  it("lets the customer drop an item from the plan before adding", async () => {
    localStorage.setItem("aq-tank-planner-v1", JSON.stringify({ step: 3, needsTank: false, lengthCm: 60, widthCm: 30, heightCm: 35, type: "community", room: "cold", budget: "full" }));
    renderPage();
    await screen.findByText(/— 100 واط/);
    fireEvent.click(screen.getByRole("checkbox", { name: /شيل سخان/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /أضف الكل للسلة/ })[0]!);
    await waitFor(() => expect(addItems).toHaveBeenCalledTimes(1));
    const added = addItems.mock.calls[0]![0] as Product[];
    expect(added.map((p) => p.id)).toEqual(["cond"]);
  });

  it("sends the missing items to WhatsApp with the tank size", async () => {
    localStorage.setItem("aq-tank-planner-v1", JSON.stringify({ step: 3, needsTank: false, lengthCm: 60, widthCm: 30, heightCm: 35, type: "community", room: "cold", budget: "full" }));
    renderPage();
    await screen.findByText(/— 100 واط/);
    fireEvent.click(screen.getByRole("button", { name: /اسألنا بالواتساب/ }));
    expect(openWhatsApp).toHaveBeenCalledTimes(1);
    const ctx = openWhatsApp.mock.calls[0]![0] as { message: string };
    expect(ctx.message).toContain("60×30×35");
    expect(ctx.message).toContain("فلتر");
  });
});
