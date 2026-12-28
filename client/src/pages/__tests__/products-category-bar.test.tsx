import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Product } from "@/types";

vi.mock("wouter", () => ({
  useLocation: () => [window.location.pathname, vi.fn()],
  useSearch: () => window.location.search.slice(1),
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/hooks/use-in-view", () => ({ useInView: () => ({ ref: { current: null }, inView: false }) }));
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/i18n/locale-context", () => ({ useLocale: () => ({ locale: "ar", dir: "rtl" }) }));
vi.mock("@/lib/posthog", () => ({ phTrackCategoryClick: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ trackViewItemList: vi.fn() }));
vi.mock("@/lib/api", () => ({ fetchProducts: vi.fn(), fetchProductAttributes: vi.fn(), fetchPersonalizedOrder: vi.fn() }));
vi.mock("@/components/seo/meta-tags", () => ({ MetaTags: () => null, ItemListSchema: () => null, BreadcrumbSchema: () => null }));
vi.mock("@/components/seo/guide-links-section", () => ({ GuideLinksSection: () => null }));
vi.mock("@/components/seo/category-intro", () => ({ CategoryIntro: () => null }));
vi.mock("@/components/back-to-top", () => ({ BackToTop: () => null }));
vi.mock("@/components/products/product-comparison", () => ({ ComparisonDrawer: () => null }));
vi.mock("@/components/products/filter-bar", () => ({ FilterBar: () => null }));
vi.mock("@/components/products/product-card", () => ({
  ProductCard: ({ product }: { product: Product }) => <article data-testid="product-card">{product.category}</article>,
}));

import Products from "../products";
import { fetchProducts, fetchProductAttributes } from "@/lib/api";

const HEATERS = "التحكم بالحرارة", FILTERS = "الفلترة والتنقية", LIGHTS = "الإضاءة";
const products = [HEATERS, HEATERS, FILTERS, FILTERS, FILTERS, LIGHTS].map((category, i) => ({
  id: String(i), slug: `p-${i}`, name: `p ${i}`, category, brand: "YEE", price: 1000, stock: 2,
  rating: 0, reviewCount: 0, thumbnail: "", images: [],
})) as unknown as Product[];
let client: QueryClient;

function open(url: string) {
  window.sessionStorage.clear();
  window.history.replaceState({}, "", url);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><Products /></QueryClientProvider>);
}
const chip = (name: RegExp) => screen.getAllByRole("button", { name }).find(button => button.hasAttribute("aria-pressed"))!;
const shown = () => screen.getAllByTestId("product-card").map(card => card.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchProductAttributes).mockResolvedValue({ categories: [HEATERS, FILTERS, LIGHTS], brands: ["YEE"], minPrice: 0, maxPrice: 5000 });
  vi.mocked(fetchProducts).mockImplementation(async params => {
    const wanted = (params as { category?: string[] } | undefined)?.category;
    return { products: wanted ? products.filter(p => wanted.includes(p.category)) : products };
  });
});
afterEach(() => client.clear());

it("keeps all categories and their numbers after choosing one, and switches in one tap", async () => {
  const user = userEvent.setup();
  open("/products");
  await waitFor(() => expect(chip(/categoryBar\.filters|فلاتر/)).toHaveTextContent("(3)"));

  await user.click(chip(/categoryBar\.heaters|سخانات/));
  await waitFor(() => expect(shown()).toEqual([HEATERS, HEATERS]));
  expect(chip(/categoryBar\.heaters|سخانات/)).toHaveAttribute("aria-pressed", "true");
  expect(chip(/categoryBar\.filters|فلاتر/)).toHaveTextContent("(3)");
  expect(chip(/categoryBar\.lighting|إضاءة/)).toHaveTextContent("(1)");

  await user.click(chip(/categoryBar\.filters|فلاتر/));
  await waitFor(() => expect(shown()).toEqual([FILTERS, FILTERS, FILTERS]));
  expect(chip(/categoryBar\.heaters|سخانات/)).toHaveAttribute("aria-pressed", "false");
});

it("shows every category when the page opens from a category link", async () => {
  open(`/products?category=${encodeURIComponent(HEATERS)}`);
  await waitFor(() => expect(shown()).toEqual([HEATERS, HEATERS]));
  expect(chip(/categoryBar\.filters|فلاتر/)).toBeInTheDocument();
  expect(chip(/categoryBar\.lighting|إضاءة/)).toBeInTheDocument();
  expect(fetchProducts).toHaveBeenCalledTimes(1);
});
