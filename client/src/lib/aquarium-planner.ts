/**
 * مخطط تجهيز الحوض — يحسب شنو يحتاج الحوض من حجمه ونوعه ومكانه،
 * ويختار منتجات حقيقية من كتالوج AQUAVO (أرخص خيار متوفر يغطي الحاجة).
 *
 * القيم هنا قواعد عملية متعارف عليها بالهواية، مو قياسات مختبر:
 * - السخان: تقريباً 1 واط لكل لتر بغرفة مدفأة، و1.5 بغرفة باردة (شتاء العراق).
 * - الفلتر: يدور ماي الحوض 4 مرات بالساعة على الأقل (6 للجولدفش)، والفايتر والروبيان يحتاجون تيار هادئ.
 * - التربة: سمك 5 سم للنباتات، و3 سم رمل لباقي الأنواع.
 */
import type { Product, ProductVariant } from "@/types";

export type TankType = "community" | "planted" | "betta" | "goldfish" | "shrimp";
export type RoomTemp = "warm" | "cold";

export interface PlannerInput {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  type: TankType;
  room: RoomTemp;
  needsTank: boolean;
}

export type NeedId =
  | "tank"
  | "filter"
  | "heater"
  | "light"
  | "substrate"
  | "conditioner"
  | "bacteria"
  | "thermometer"
  | "test"
  | "airpump";

export interface PlannedPick {
  product: Product;
  variant?: ProductVariant;
  unitPrice: number;
  quantity: number;
  label: string;
}

export interface PlannedNeed {
  id: NeedId;
  title: string;
  target: string;
  why: string;
  essential: boolean;
  pick: PlannedPick | null;
}

export interface TankFacts {
  grossLiters: number;
  waterLiters: number;
  waterKg: number;
  totalKg: number;
  heaterWatts: number | null;
  filterLph: number;
  substrateLiters: number;
}

export const TYPE_INFO: Record<TankType, { title: string; blurb: string; tropical: boolean; gentleFlow: boolean; turnover: number }> = {
  community: { title: "أسماك مجتمع", blurb: "أسماك صغيرة هادئة تعيش سوية", tropical: true, gentleFlow: false, turnover: 4 },
  planted: { title: "حوض نباتي", blurb: "نباتات حية وتربة مغذية وإضاءة قوية", tropical: true, gentleFlow: false, turnover: 4 },
  betta: { title: "فايتر", blurb: "سمكة وحدة بحوض هادئ ودافي", tropical: true, gentleFlow: true, turnover: 3 },
  goldfish: { title: "جولدفش", blurb: "سمك كبير يوسخ هواي ويحب المي الأبرد", tropical: false, gentleFlow: false, turnover: 6 },
  shrimp: { title: "روبيان", blurb: "روبيان صغير يحتاج فلتر إسفنجي ومي مستقرة", tropical: true, gentleFlow: true, turnover: 3 },
};

const NUM = /(\d+(?:\.\d+)?)/;

function firstNumber(text: string, unit: RegExp): number | null {
  const m = text.match(new RegExp(NUM.source + "\\s*" + unit.source));
  return m ? Number(m[1]) : null;
}

export function computeFacts(input: PlannerInput): TankFacts {
  const { lengthCm: L, widthCm: W, heightCm: H } = input;
  const grossLiters = Math.round((L * W * H) / 100) / 10;
  // الماي الفعلي أقل: فراغ فوك الماي (~2 سم) وتربة وديكور (~10%)
  const waterLiters = Math.max(0, Math.round(((L * W * Math.max(0, H - 2)) / 1000) * 0.9));
  const info = TYPE_INFO[input.type];
  const perLiter = input.room === "cold" ? 1.5 : 1;
  const heaterWatts = info.tropical ? Math.max(25, Math.round((waterLiters * perLiter) / 5) * 5) : null;
  const filterLph = Math.round(waterLiters * info.turnover);
  const depthCm = input.type === "planted" ? 5 : 3;
  const substrateLiters = Math.round((L * W * depthCm) / 100) / 10;
  const glassKg = Math.round(((2 * (L * H + W * H) + L * W) * 0.6 * 2.5) / 1000); // زجاج 6 ملم تقريباً
  const substrateKg = Math.round(substrateLiters * 1.5);
  return {
    grossLiters,
    waterLiters,
    waterKg: waterLiters,
    totalKg: waterLiters + glassKg + substrateKg,
    heaterWatts,
    filterLph,
    substrateLiters,
  };
}

/* ───────── اختيار المنتجات من الكتالوج ───────── */

function isPurchasableVariant(v: ProductVariant): boolean {
  return !v.isArchived && v.availabilityStatus !== "coming_soon" && v.priceStatus !== "pending" && Number(v.price) > 0 && Number(v.stock) > 0;
}

interface Option {
  product: Product;
  variant?: ProductVariant;
  label: string;
  price: number;
  inStock: boolean;
  stock: number;
}

function optionsOf(p: Product): Option[] {
  if (p.hasVariants && p.variants?.length) {
    return p.variants
      .filter((v) => !v.isArchived)
      .map((v) => ({ product: p, variant: v, label: `${p.name} — ${v.label}`, price: Number(v.price) || 0, inStock: isPurchasableVariant(v), stock: Number(v.stock) || 0 }));
  }
  const price = Number(p.price) || 0;
  return [{ product: p, label: p.name, price, inStock: price > 0 && Number(p.stock ?? 0) > 0, stock: Number(p.stock ?? 0) }];
}

function optText(o: Option): string {
  return `${o.product.name} ${o.variant?.label ?? ""}`;
}

/** رقم من الخيار نفسه أولاً (مثلاً «100 واط»)، وبعدها من اسم المنتج إذا ما عنده خيارات */
function specNumber(o: Option, unit: RegExp): number | null {
  if (o.variant) {
    const fromVariant = firstNumber(`${o.variant.label} ${Object.values(o.variant.specifications ?? {}).join(" ")}`, unit);
    if (fromVariant !== null) return fromVariant;
    if (o.product.variants && o.product.variants.length > 1) return null;
  }
  return firstNumber(o.product.name, unit);
}

/** هل الخيار يباع بالكيلو؟ */
function soldPerKg(o: Option): boolean {
  const spec = o.variant?.specifications ?? {};
  return /كغ|كيلو/.test(`${o.variant?.label ?? ""} ${String(spec["وحدة البيع"] ?? "")}`);
}

function cheapest(opts: Option[]): Option | null {
  const inStock = opts.filter((o) => o.inStock).sort((a, b) => a.price - b.price);
  return inStock[0] ?? null;
}

const MATCH = {
  tank: (p: Product) => p.category === "أحواض" && /حوض/.test(p.name) && !/حامل|غطاء|إكسسوار/.test(p.name),
  heater: (p: Product) => p.category === "التحكم بالحرارة" && /سخان/.test(p.name),
  filter: (p: Product) =>
    p.category === "الفلترة والتنقية" && /فلتر/.test(p.name) && !/ميديا|إسفنج بديل|لباد|قطن|أنبوب|خرطوم|وصلات|كيس|ماصات|مشبك|حجرة|كربون|حلقات|طوب|واقي|سكيمر/.test(p.name),
  sponge: (p: Product) => p.category === "الفلترة والتنقية" && /فلتر إسفنجي/.test(p.name),
  light: (p: Product) => p.category === "الإضاءة" && /إضاءة|إنارة/.test(p.name) && !/حامل/.test(p.name),
  conditioner: (p: Product) => /معالج مياه|مزيل الكلور/.test(p.name),
  bacteria: (p: Product) => /بكتيريا نافعة/.test(p.name),
  thermometer: (p: Product) => /ميزان حرارة/.test(p.name),
  test: (p: Product) => /شرائط فحص|اختبار سائل/.test(p.name),
  plantSoil: (p: Product) => /تربة أكواسكيب|تربة.*نبات/.test(p.name),
  sand: (p: Product) => p.category === "تربة وديكور" && /رمل/.test(p.name),
  airpump: (p: Product) => /مضخة هواء/.test(p.name),
};

function pickTank(products: Product[], input: PlannerInput): Option | null {
  const opts = products.filter(MATCH.tank).flatMap(optionsOf);
  const target = (input.lengthCm * input.widthCm * input.heightCm) / 1000;
  const scored = opts
    .map((o) => {
      const m = optText(o).match(/(\d+)\s*×\s*(\d+)\s*×\s*(\d+)/);
      const liters = m ? (Number(m[1]) * Number(m[2]) * Number(m[3])) / 1000 : null;
      return { o, liters };
    })
    .filter((x) => x.o.inStock && x.liters !== null && x.liters >= target * 0.85)
    .sort((a, b) => (a.liters ?? 0) - (b.liters ?? 0));
  return scored[0]?.o ?? null;
}

function pickHeater(products: Product[], watts: number): { opt: Option; qty: number } | null {
  const opts = products
    .filter(MATCH.heater)
    .flatMap(optionsOf)
    .map((o) => ({ o, w: specNumber(o, /واط/) }))
    .filter((x): x is { o: Option; w: number } => x.o.inStock && x.w !== null);
  if (!opts.length) return null;
  // سخان واحد يكفي إذا قدرته تغطي الحاجة؛ وإلا سخانين (أأمن وتوزيع حرارة أحسن)
  const single = opts.filter((x) => x.w >= watts).sort((a, b) => a.o.price - b.o.price || a.w - b.w)[0];
  if (single && watts <= 300) return { opt: single.o, qty: 1 };
  const half = opts.filter((x) => x.w * 2 >= watts).sort((a, b) => a.o.price - b.o.price || a.w - b.w)[0];
  if (half && half.o.stock >= 2) return { opt: half.o, qty: 2 };
  return single ? { opt: single.o, qty: 1 } : null;
}

function pickFilter(products: Product[], lph: number, gentle: boolean): Option | null {
  if (gentle) {
    const sponge = cheapest(products.filter(MATCH.sponge).flatMap(optionsOf));
    if (sponge) return sponge;
  }
  const opts = products
    .filter(MATCH.filter)
    .flatMap(optionsOf)
    .map((o) => ({ o, f: specNumber(o, /لتر\s*\/\s*ساعة/) }))
    // الفلتر الإسفنجي ما يكفي حوض أسماك عادي كبير؛ والمعروف تدفقه يتقدم على غير المعروف
    .filter((x) => x.o.inStock && (x.f === null || x.f >= lph) && (lph <= 160 || !MATCH.sponge(x.o.product)))
    .sort((a, b) => Number(a.f === null) - Number(b.f === null) || a.o.price - b.o.price);
  return opts[0]?.o ?? null;
}

/** أرخص خيار تربة/رمل وحدته معروفة (لتر أو كيلو) ومخزونه يكفي الكمية كاملة */
function pickSubstrate(opts: Option[], liters: number): { opt: Option; qty: number } | null {
  const candidates = opts
    .filter((o) => o.inStock)
    .map((o) => {
      const perLiter = specNumber(o, /لتر/);
      const qty = perLiter ? Math.ceil(liters / perLiter) : soldPerKg(o) ? Math.ceil(liters * 1.5) : null;
      return { o, qty };
    })
    .filter((x): x is { o: Option; qty: number } => x.qty !== null && x.qty > 0 && x.o.stock >= x.qty)
    .sort((a, b) => a.o.price * a.qty - b.o.price * b.qty);
  return candidates[0] ? { opt: candidates[0].o, qty: candidates[0].qty } : null;
}

function toPick(o: Option | null, quantity = 1): PlannedPick | null {
  if (!o) return null;
  return { product: o.product, variant: o.variant, unitPrice: o.price, quantity, label: o.label };
}

export function planAquarium(input: PlannerInput, products: Product[]): { facts: TankFacts; needs: PlannedNeed[] } {
  const facts = computeFacts(input);
  const info = TYPE_INFO[input.type];
  const needs: PlannedNeed[] = [];

  if (input.needsTank) {
    needs.push({
      id: "tank",
      title: "الحوض",
      target: `\u2066${input.lengthCm}×${input.widthCm}×${input.heightCm}\u2069 سم أو أكبر شوية`,
      why: "أقرب حوض متوفر لمقاسك من نفس الحجم أو أكبر",
      essential: true,
      pick: toPick(pickTank(products, input)),
    });
  }

  const filterOpt = pickFilter(products, facts.filterLph, info.gentleFlow);
  needs.push({
    id: "filter",
    title: info.gentleFlow ? "فلتر إسفنجي هادئ" : "فلتر",
    target: info.gentleFlow ? "تيار خفيف، يكفي حجم الحوض" : `تدفق ${facts.filterLph} لتر/ساعة أو أكثر`,
    why: info.gentleFlow
      ? "الفايتر والروبيان يتعبون من التيار القوي، والإسفنج يحمي الصغار من السحب"
      : `يدور ماي الحوض ${info.turnover} مرات بالساعة حتى تشتغل البكتيريا النافعة ويبقى الماي صافي`,
    essential: true,
    pick: toPick(filterOpt),
  });
  if (info.gentleFlow && filterOpt && MATCH.sponge(filterOpt.product)) {
    needs.push({
      id: "airpump",
      title: "مضخة هواء",
      target: "تشغّل الفلتر الإسفنجي",
      why: "الفلتر الإسفنجي يشتغل بالهواء، فيحتاج مضخة وخرطوم",
      essential: true,
      pick: toPick(cheapest(products.filter(MATCH.airpump).flatMap(optionsOf))),
    });
  }

  if (facts.heaterWatts !== null) {
    const h = pickHeater(products, facts.heaterWatts);
    needs.push({
      id: "heater",
      title: "سخان",
      target: `${facts.heaterWatts} واط تقريباً${h && h.qty > 1 ? " (سخانين)" : ""}`,
      why: input.room === "cold" ? "الغرفة تبرد بالشتاء، والأسماك الاستوائية تحتاج 24–27 درجة ثابتة" : "يثبت الحرارة بين 24–27 درجة ليل ونهار",
      essential: true,
      pick: h ? toPick(h.opt, h.qty) : null,
    });
  }

  needs.push({
    id: "light",
    title: input.type === "planted" ? "إضاءة نباتات" : "إضاءة",
    target: input.type === "planted" ? "إضاءة نباتات بمؤقت" : "إضاءة LED عادية",
    why: input.type === "planted" ? "النباتات الحية تعيش على الضوء، 6–8 ساعات يومياً" : "حتى تشوف الحوض، 6–8 ساعات يومياً بمؤقت تقلل الطحالب",
    essential: input.type === "planted",
    pick: toPick(cheapest(products.filter(MATCH.light).flatMap(optionsOf))),
  });

  const sub = pickSubstrate(products.filter(input.type === "planted" ? MATCH.plantSoil : MATCH.sand).flatMap(optionsOf), facts.substrateLiters);
  needs.push({
    id: "substrate",
    title: input.type === "planted" ? "تربة نباتات" : "رمل للقاع",
    target: `حوالي ${facts.substrateLiters} لتر`,
    why: input.type === "planted" ? "تربة مغذية بسمك 5 سم تمسك جذور النباتات" : "طبقة 3 سم تعطي مكان للبكتيريا وشكل طبيعي",
    essential: input.type === "planted",
    pick: sub ? toPick(sub.opt, sub.qty) : null,
  });

  needs.push({
    id: "conditioner",
    title: "معالج ماي",
    target: "يكفي أول تعبئة وتبديلات الشهر",
    why: "ماي الحنفية بيه كلور يقتل البكتيريا النافعة والأسماك",
    essential: true,
    pick: toPick(cheapest(products.filter(MATCH.conditioner).flatMap(optionsOf))),
  });
  needs.push({
    id: "bacteria",
    title: "بكتيريا نافعة",
    target: "للتأسيس",
    why: "تسرّع دورة النيتروجين حتى يصير الحوض جاهز للأسماك أسرع",
    essential: true,
    pick: toPick(cheapest(products.filter(MATCH.bacteria).flatMap(optionsOf))),
  });
  needs.push({
    id: "thermometer",
    title: "ميزان حرارة",
    target: "تراقب الحرارة بعينك",
    why: "حتى تتأكد السخان شغال صح",
    essential: facts.heaterWatts !== null,
    pick: toPick(cheapest(products.filter(MATCH.thermometer).flatMap(optionsOf))),
  });
  needs.push({
    id: "test",
    title: "فحص ماي",
    target: "نتريت أو شرائط شاملة",
    why: "تعرف متى الحوض صار آمن تضيف أسماك",
    essential: false,
    pick: toPick(cheapest(products.filter(MATCH.test).flatMap(optionsOf))),
  });

  return { facts, needs };
}

export function planTotal(needs: PlannedNeed[]): { total: number; count: number; missing: PlannedNeed[] } {
  let total = 0;
  let count = 0;
  for (const n of needs) {
    if (n.pick) {
      total += n.pick.unitPrice * n.pick.quantity;
      count += n.pick.quantity;
    }
  }
  return { total, count, missing: needs.filter((n) => !n.pick) };
}

export interface CatalogTank {
  product: Product;
  variant: ProductVariant | undefined;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  liters: number;
  price: number;
  inStock: boolean;
  label: string;
}

/** أحواض الكتالوج اللي مقاسها مكتوب بالخيار (طول×عرض×ارتفاع)، المتوفر أولاً ومن الأصغر للأكبر */
export function listCatalogTanks(products: Product[]): CatalogTank[] {
  return products
    .filter(MATCH.tank)
    .flatMap(optionsOf)
    .map((o): CatalogTank | null => {
      const m = optText(o).match(/(\d+)\s*×\s*(\d+)\s*×\s*(\d+)/);
      if (!m) return null;
      const [l, w, h] = [Number(m[1]), Number(m[2]), Number(m[3])];
      return {
        product: o.product,
        variant: o.variant,
        lengthCm: l,
        widthCm: w,
        heightCm: h,
        liters: Math.round((l * w * h) / 100) / 10,
        price: o.price,
        inStock: o.inStock,
        label: `${l}×${w}×${h} سم`,
      };
    })
    .filter((t): t is CatalogTank => t !== null)
    .sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.liters - b.liters);
}
