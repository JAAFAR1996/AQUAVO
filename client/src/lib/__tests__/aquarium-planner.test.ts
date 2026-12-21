import { describe, expect, it } from "vitest";
import type { Product } from "@/types";
import { computeFacts, planAquarium, planTotal, type PlannerInput } from "../aquarium-planner";

const base = { brand: "", rating: 0, reviewCount: 0, thumbnail: "", images: [] } as const;
const product = (p: Partial<Product> & Pick<Product, "id" | "name" | "category">): Product =>
  ({ slug: p.id, price: 0, stock: 0, ...base, ...p }) as Product;

const catalog: Product[] = [
  product({
    id: "heater",
    name: "سخان ستانلس | 50 / 100 / 200 واط",
    category: "التحكم بالحرارة",
    price: 15000,
    hasVariants: true,
    variants: [
      { id: "50", label: "50 واط", price: 15000, stock: 3 },
      { id: "100", label: "100 واط", price: 16000, stock: 3 },
      { id: "200", label: "200 واط", price: 18000, stock: 1 },
    ],
  }),
  product({ id: "hob", name: "فلتر معلق 500 لتر/ساعة", category: "الفلترة والتنقية", price: 20000, stock: 4 }),
  product({ id: "media", name: "ميديا فلترة بيولوجية", category: "الفلترة والتنقية", price: 5000, stock: 9 }),
  product({ id: "sponge", name: "فلتر إسفنجي هوائي", category: "الفلترة والتنقية", price: 3000, stock: 5 }),
  product({ id: "pump", name: "مضخة هواء صغيرة", category: "التهوية والأكسجين", price: 9000, stock: 2 }),
  product({ id: "cond", name: "معالج مياه للأحواض — 500 مل", category: "معالجة المياه", price: 10000, stock: 2 }),
  product({
    id: "soil",
    name: "تربة أكواسكيب للنباتات المائية | 1.5 أو 3 لتر",
    category: "تربة وديكور",
    price: 6000,
    hasVariants: true,
    variants: [
      { id: "s", label: "1.5 لتر", price: 6000, stock: 20 },
      { id: "l", label: "3 لتر", price: 11000, stock: 1 },
    ],
  }),
];

const input: PlannerInput = { lengthCm: 60, widthCm: 30, heightCm: 35, type: "community", room: "cold", needsTank: false };

describe("aquarium planner", () => {
  it("computes realistic water volume, weight and equipment targets", () => {
    const f = computeFacts(input);
    expect(f.grossLiters).toBe(63);
    expect(f.waterLiters).toBeLessThan(f.grossLiters);
    expect(f.heaterWatts).toBe(80); // 53 لتر × 1.5 بغرفة باردة
    expect(f.filterLph).toBe(f.waterLiters * 4);
    expect(computeFacts({ ...input, type: "goldfish" }).heaterWatts).toBeNull();
  });

  it("reads heater power from the variant, not the product name, and covers the need", () => {
    const heater = planAquarium(input, catalog).needs.find((n) => n.id === "heater");
    expect(heater?.pick?.variant?.id).toBe("100");
  });

  it("ignores filter media and picks a filter strong enough", () => {
    const filter = planAquarium(input, catalog).needs.find((n) => n.id === "filter");
    expect(filter?.pick?.product.id).toBe("hob");
  });

  it("gives betta a gentle sponge filter plus the air pump that drives it", () => {
    const needs = planAquarium({ ...input, type: "betta", lengthCm: 40, widthCm: 25, heightCm: 25 }, catalog).needs;
    expect(needs.find((n) => n.id === "filter")?.pick?.product.id).toBe("sponge");
    expect(needs.find((n) => n.id === "airpump")?.pick?.product.id).toBe("pump");
  });

  it("orders enough planted soil and never more than is in stock", () => {
    const soil = planAquarium({ ...input, type: "planted" }, catalog).needs.find((n) => n.id === "substrate");
    expect(soil?.pick?.variant?.id).toBe("s");
    expect(soil?.pick?.quantity).toBe(Math.ceil(computeFacts({ ...input, type: "planted" }).substrateLiters / 1.5));
  });

  it("reports out-of-stock needs instead of inventing a product", () => {
    const { needs } = planAquarium(input, catalog);
    const { missing, total } = planTotal(needs);
    expect(missing.map((m) => m.id)).toContain("light");
    expect(total).toBeGreaterThan(0);
  });
});
