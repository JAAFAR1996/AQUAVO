import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocale } from "@/i18n/locale-context";
import { ArrowLeft, ArrowRight, Check, Info, MessageCircle, ShoppingBag, Snowflake, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MetaTags } from "@/components/seo/meta-tags";
import { useCart } from "@/contexts/cart-context";
import { fetchProducts } from "@/lib/api";
import { openWhatsApp } from "@/lib/whatsapp";
import { cn, formatIQD } from "@/lib/utils";
import type { Product } from "@/types";
import {
  TYPE_INFO,
  computeFacts,
  listCatalogTanks,
  planAquarium,
  type CatalogTank,
  type PlannedNeed,
  type PlannerInput,
  type TankFacts,
  type RoomTemp,
  type TankType,
} from "@/lib/aquarium-planner";

/* ───────── الحالة ───────── */

type Budget = "full" | "essential";

interface PlannerState {
  step: number;
  needsTank: boolean;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  type: TankType;
  room: RoomTemp;
  budget: Budget;
}

const STORAGE_KEY = "aq-tank-planner-v1";
const DEFAULT_STATE: PlannerState = {
  step: 0,
  needsTank: false,
  lengthCm: 60,
  widthCm: 30,
  heightCm: 35,
  type: "community",
  room: "cold",
  budget: "full",
};

const TYPES: TankType[] = ["community", "planted", "betta", "goldfish", "shrimp"];
const STEP_KEYS = ["stepTank", "stepType", "stepPlace", "stepPlan"] as const;
const SIZE_PRESETS = [
  { l: 40, w: 25, h: 25, key: "sizeSmall" },
  { l: 60, w: 30, h: 35, key: "sizeMedium" },
  { l: 80, w: 35, h: 40, key: "sizeLarge" },
  { l: 100, w: 40, h: 50, key: "sizeXLarge" },
] as const;
const TYPE_KEYS: Record<TankType, string> = {
  community: "typeCommunity",
  planted: "typePlanted",
  betta: "typeBetta",
  goldfish: "typeGoldfish",
  shrimp: "typeShrimp",
};

type Tp = (key: string, options?: Record<string, unknown>) => string;

/** نص كل حاجة حسب اللغة ونوع الحوض */
function needCopy(need: PlannedNeed, input: PlannerInput, facts: TankFacts, tp: Tp): { title: string; target: string; why: string } {
  const info = TYPE_INFO[input.type];
  const planted = input.type === "planted";
  const dims = `\u2066${input.lengthCm}×${input.widthCm}×${input.heightCm}\u2069`;
  switch (need.id) {
    case "tank":
      return { title: tp("needTank"), target: tp("needTankTarget", { v0: dims }), why: tp("needTankWhy") };
    case "filter":
      return info.gentleFlow
        ? { title: tp("needSponge"), target: tp("needSpongeTarget"), why: tp("needSpongeWhy") }
        : { title: tp("needFilter"), target: tp("needFilterTarget", { v0: facts.filterLph }), why: tp("needFilterWhy", { v0: info.turnover }) };
    case "airpump":
      return { title: tp("needAirPump"), target: tp("needAirPumpTarget"), why: tp("needAirPumpWhy") };
    case "heater":
      return {
        title: tp("needHeater"),
        target: tp((need.pick?.quantity ?? 1) > 1 ? "needHeaterTargetTwo" : "needHeaterTarget", { v0: facts.heaterWatts ?? 0 }),
        why: tp(input.room === "cold" ? "needHeaterWhyCold" : "needHeaterWhyWarm"),
      };
    case "light":
      return planted
        ? { title: tp("needLightPlanted"), target: tp("needLightPlantedTarget"), why: tp("needLightPlantedWhy") }
        : { title: tp("needLight"), target: tp("needLightTarget"), why: tp("needLightWhy") };
    case "substrate":
      return {
        title: tp(planted ? "needSoil" : "needSand"),
        target: tp("needSubstrateTarget", { v0: facts.substrateLiters }),
        why: tp(planted ? "needSoilWhy" : "needSandWhy"),
      };
    case "conditioner":
      return { title: tp("needConditioner"), target: tp("needConditionerTarget"), why: tp("needConditionerWhy") };
    case "bacteria":
      return { title: tp("needBacteria"), target: tp("needBacteriaTarget"), why: tp("needBacteriaWhy") };
    case "thermometer":
      return { title: tp("needThermometer"), target: tp("needThermometerTarget"), why: tp("needThermometerWhy") };
    case "test":
      return { title: tp("needTest"), target: tp("needTestTarget"), why: tp("needTestWhy") };
  }
}
const LIMITS = { lengthCm: [20, 200], widthCm: [15, 80], heightCm: [15, 80] } as const;

function clampDim(key: keyof typeof LIMITS, v: number): number {
  const [min, max] = LIMITS[key];
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, Math.round(v)));
}

function loadState(): PlannerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PlannerState>;
    const merged = { ...DEFAULT_STATE, ...parsed };
    return {
      step: Math.min(3, Math.max(0, Number(merged.step) || 0)),
      needsTank: Boolean(merged.needsTank),
      lengthCm: clampDim("lengthCm", Number(merged.lengthCm)),
      widthCm: clampDim("widthCm", Number(merged.widthCm)),
      heightCm: clampDim("heightCm", Number(merged.heightCm)),
      type: TYPES.includes(merged.type as TankType) ? (merged.type as TankType) : DEFAULT_STATE.type,
      room: merged.room === "warm" ? "warm" : "cold",
      budget: merged.budget === "essential" ? "essential" : "full",
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function tankImage(type: TankType, width: 480 | 960): string {
  return `/images/journey/tank-${type}-v1-${width}.webp`;
}

/** المنتج اللي ينضاف للسلة — بنفس طريقة صفحة المنتج إذا عنده خيار محدد */
function cartProduct(need: PlannedNeed): Product | null {
  const pick = need.pick;
  if (!pick) return null;
  if (!pick.variant) return pick.product;
  return {
    ...pick.product,
    price: Number(pick.variant.price),
    stock: Number(pick.variant.stock),
    _variantId: pick.variant.id,
    _variantLabel: pick.variant.label,
  } as Product;
}

/* ───────── أجزاء صغيرة ───────── */

function ChoiceCard({ selected, onClick, children, className }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative w-full rounded-2xl border bg-card p-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/50",
        className,
      )}
    >
      {selected && (
        <span className="absolute end-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
      {children}
    </button>
  );
}

function DimInput({ label, value, onChange, field, unit, aria }: { label: string; value: number; onChange: (v: number) => void; field: keyof typeof LIMITS; unit: string; aria: string }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const [min, max] = LIMITS[field];
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center rounded-xl border border-border bg-background">
        <input
          inputMode="numeric"
          type="number"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => onChange(clampDim(field, Number(draft)))}
          className="w-full bg-transparent px-3 py-2.5 text-lg font-semibold tabular-nums outline-none"
          aria-label={aria}
        />
        <span className="pe-3 text-sm text-muted-foreground">{unit}</span>
      </div>
    </label>
  );
}

/** المقاسات تنقرا من اليسار لليمين حتى ما تنقلب داخل النص العربي */
function Dims({ l, w, h }: { l: number; w: number; h: number }) {
  return <bdi dir="ltr" className="tabular-nums">{l}×{w}×{h}</bdi>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
    </div>
  );
}

/* ───────── الصفحة ───────── */

export default function JourneyPlannerPage() {
  const [state, setState] = useState<PlannerState>(loadState);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const { addItems } = useCart();
  const { t } = useTranslation("tools");
  const { dir } = useLocale();
  const translate = t as unknown as (key: string, options?: Record<string, unknown>) => string;
  const tp: Tp = (key, options) => translate(`journey-planner.${key}`, options);
  const typeTitle = (type: TankType) => tp(TYPE_KEYS[type]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["products", { limit: 500, planner: true }],
    queryFn: () => fetchProducts({ limit: 500 }),
    staleTime: 60_000,
  });
  const products = useMemo(() => data?.products ?? [], [data]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* التخزين ممنوع بالمتصفح — نكمل بدونه */
    }
  }, [state]);

  const update = (patch: Partial<PlannerState>) => setState((s) => ({ ...s, ...patch }));
  const goTo = (step: number) => {
    update({ step });
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const { lengthCm, widthCm, heightCm, type, room, needsTank } = state;
  const input = useMemo(() => ({ lengthCm, widthCm, heightCm, type, room, needsTank }), [lengthCm, widthCm, heightCm, type, room, needsTank]);
  const facts = computeFacts(input);
  const tanks = useMemo(() => listCatalogTanks(products), [products]);
  const plan = useMemo(() => planAquarium(input, products), [input, products]);

  // الأساسيات بس = نشيل الكماليات افتراضياً، والزبون يكدر يرجعها
  useEffect(() => {
    setExcluded(new Set(state.budget === "essential" ? plan.needs.filter((n) => !n.essential).map((n) => n.id) : []));
  }, [state.budget, plan.needs]);

  const selected = plan.needs.filter((n) => n.pick && !excluded.has(n.id));
  const total = selected.reduce((sum, n) => sum + (n.pick ? n.pick.unitPrice * n.pick.quantity : 0), 0);
  const pieces = selected.reduce((sum, n) => sum + (n.pick?.quantity ?? 0), 0);
  const missing = plan.needs.filter((n) => !n.pick && (n.essential || state.budget === "full"));
  const selectedTank = state.needsTank
    ? tanks.find((t) => t.lengthCm === state.lengthCm && t.widthCm === state.widthCm && t.heightCm === state.heightCm) ?? null
    : null;

  const canContinue = state.step !== 0 || !state.needsTank || (selectedTank?.inStock ?? false);

  const addAll = async () => {
    const list: Product[] = [];
    for (const need of selected) {
      const p = cartProduct(need);
      if (p && need.pick) for (let i = 0; i < need.pick.quantity; i++) list.push(p);
    }
    if (!list.length) return;
    setAdding(true);
    try {
      await addItems(list);
    } finally {
      setAdding(false);
    }
  };

  const askWhatsApp = (items: PlannedNeed[]) => {
    const lines = items.map((n) => { const c = needCopy(n, input, plan.facts, tp); return `- ${c.title} (${c.target})`; }).join("\n");
    openWhatsApp({
      source: "other",
      message: tp("waPlan", { v0: `\u2066${state.lengthCm}×${state.widthCm}×${state.heightCm}\u2069`, v1: facts.waterLiters, v2: typeTitle(state.type), v3: lines }),
    });
  };

  const askCustomTank = () =>
    openWhatsApp({
      source: "other",
      message: tp("waCustom"),
    });

  /* ───── الخطوات ───── */

  const stepTank = (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard selected={!state.needsTank} onClick={() => update({ needsTank: false })}>
          <div className="font-semibold">{tp("ownTank")}</div>
          <div className="mt-1 text-sm text-muted-foreground">{tp("ownTankHint")}</div>
        </ChoiceCard>
        <ChoiceCard
          selected={state.needsTank}
          onClick={() => {
            const current = tanks.find((t) => t.inStock && t.lengthCm === state.lengthCm && t.widthCm === state.widthCm && t.heightCm === state.heightCm);
            const first = current ?? tanks.find((t) => t.inStock);
            update(first ? { needsTank: true, lengthCm: first.lengthCm, widthCm: first.widthCm, heightCm: first.heightCm } : { needsTank: true });
          }}
        >
          <div className="font-semibold">{tp("buyTank")}</div>
          <div className="mt-1 text-sm text-muted-foreground">{tp("buyTankHint")}</div>
        </ChoiceCard>
      </div>

      {!state.needsTank ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SIZE_PRESETS.map((p) => {
              const on = p.l === state.lengthCm && p.w === state.widthCm && p.h === state.heightCm;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => update({ lengthCm: p.l, widthCm: p.w, heightCm: p.h })}
                  className={cn("rounded-full border px-3.5 py-1.5 text-sm transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/50")}
                >
                  {tp(p.key)} <span className="opacity-75"><Dims l={p.l} w={p.w} h={p.h} /></span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <DimInput label={tp("length")} unit={tp("cm")} aria={tp("dimAria", { v0: tp("length") })} field="lengthCm" value={state.lengthCm} onChange={(v) => update({ lengthCm: v })} />
            <DimInput label={tp("width")} unit={tp("cm")} aria={tp("dimAria", { v0: tp("width") })} field="widthCm" value={state.widthCm} onChange={(v) => update({ widthCm: v })} />
            <DimInput label={tp("height")} unit={tp("cm")} aria={tp("dimAria", { v0: tp("height") })} field="heightCm" value={state.heightCm} onChange={(v) => update({ heightCm: v })} />
          </div>
          <p className="text-sm text-muted-foreground">{tp("measureHint")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {isLoading && <p className="text-sm text-muted-foreground">{tp("tanksLoading")}</p>}
          {!isLoading && tanks.length === 0 && <p className="text-sm text-muted-foreground">{tp("tanksNone")}</p>}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {tanks.map((tank: CatalogTank) => {
              const on = selectedTank === tank;
              return (
                <ChoiceCard
                  key={`${tank.product.id}-${tank.variant?.id ?? "base"}`}
                  selected={on}
                  onClick={() => tank.inStock && update({ lengthCm: tank.lengthCm, widthCm: tank.widthCm, heightCm: tank.heightCm })}
                  className={cn(!tank.inStock && "cursor-not-allowed opacity-55")}
                >
                  <div className="font-semibold"><Dims l={tank.lengthCm} w={tank.widthCm} h={tank.heightCm} /> {tp("cm")}</div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground tabular-nums">{tp("aboutLiters", { v0: tank.liters })}</span>
                    {tank.inStock ? <span className="font-semibold">{formatIQD(tank.price)}</span> : <span className="text-muted-foreground">{tp("unavailable")}</span>}
                  </div>
                </ChoiceCard>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border p-4 text-sm">
            <span>{tp("customText")}</span>
            <Button type="button" variant="outline" size="sm" onClick={askCustomTank}>
              <MessageCircle className="me-1.5 h-4 w-4" aria-hidden="true" />
              {tp("customCta")}
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Fact label={tp("factGross")} value={tp("liters", { v0: facts.grossLiters })} />
        <Fact label={tp("factWater")} value={tp("liters", { v0: facts.waterLiters })} />
        <Fact label={tp("factWeight")} value={tp("kg", { v0: facts.totalKg })} />
      </div>
    </div>
  );

  const stepType = (
    <div className="grid gap-3 sm:grid-cols-2">
      {TYPES.map((type) => (
        <ChoiceCard key={type} selected={state.type === type} onClick={() => update({ type })} className="overflow-hidden p-0">
          <img src={tankImage(type, 480)} alt={tp("tankAlt", { v0: typeTitle(type) })} width={480} height={300} loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover" />
          <div className="p-4">
            <div className="font-semibold">{typeTitle(type)}</div>
            <div className="mt-1 text-sm text-muted-foreground">{tp(`${TYPE_KEYS[type]}Blurb`)}</div>
          </div>
        </ChoiceCard>
      ))}
    </div>
  );

  const heavy = facts.totalKg >= 60;
  const stepPlace = (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div className="font-semibold">{tp("roomTitle")}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard selected={state.room === "cold"} onClick={() => update({ room: "cold" })}>
            <Snowflake className="mb-2 h-5 w-5 text-primary" aria-hidden="true" />
            <div className="font-semibold">{tp("roomCold")}</div>
            <div className="mt-1 text-sm text-muted-foreground">{tp("roomColdHint")}</div>
          </ChoiceCard>
          <ChoiceCard selected={state.room === "warm"} onClick={() => update({ room: "warm" })}>
            <Sun className="mb-2 h-5 w-5 text-primary" aria-hidden="true" />
            <div className="font-semibold">{tp("roomWarm")}</div>
            <div className="mt-1 text-sm text-muted-foreground">{tp("roomWarmHint")}</div>
          </ChoiceCard>
        </div>
        {!TYPE_INFO[state.type].tropical && <p className="text-sm text-muted-foreground">{tp("goldfishNoHeater")}</p>}
      </div>

      <div className="space-y-2.5">
        <div className="font-semibold">{tp("budgetTitle")}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard selected={state.budget === "full"} onClick={() => update({ budget: "full" })}>
            <div className="font-semibold">{tp("budgetFull")}</div>
            <div className="mt-1 text-sm text-muted-foreground">{tp("budgetFullHint")}</div>
          </ChoiceCard>
          <ChoiceCard selected={state.budget === "essential"} onClick={() => update({ budget: "essential" })}>
            <div className="font-semibold">{tp("budgetEssential")}</div>
            <div className="mt-1 text-sm text-muted-foreground">{tp("budgetEssentialHint")}</div>
          </ChoiceCard>
        </div>
      </div>

      <div className={cn("flex gap-3 rounded-2xl border p-4 text-sm", heavy ? "border-amber-500/50 bg-amber-500/10" : "border-border bg-muted/40")}>
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p>
            <strong>{tp("weightLine", { v0: facts.totalKg })}</strong> {tp(heavy ? "weightHeavy" : "weightLight")}
          </p>
          <p className="text-muted-foreground">{tp("placeTip")}</p>
        </div>
      </div>
    </div>
  );

  const stepPlan = (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Fact label={tp("factWater")} value={tp("liters", { v0: plan.facts.waterLiters })} />
        <Fact label={tp("factFilter")} value={tp("lph", { v0: plan.facts.filterLph })} />
        <Fact label={tp("factHeater")} value={plan.facts.heaterWatts ? tp("watts", { v0: plan.facts.heaterWatts }) : tp("factNoHeater")} />
        <Fact label={tp("factWeight")} value={tp("kg", { v0: plan.facts.totalKg })} />
      </div>

      {isError && (
        <div className="rounded-2xl border border-border p-4 text-sm">
          {tp("planError")}{" "}
          <button type="button" className="font-semibold underline" onClick={() => refetch()}>{tp("planRetry")}</button>
        </div>
      )}
      {isLoading && <p className="text-sm text-muted-foreground">{tp("planLoading")}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <div>
          <div className="text-xs text-muted-foreground">{tp("total", { v0: pieces })}</div>
          <div className="text-xl font-bold tabular-nums">{formatIQD(total)}</div>
        </div>
        <Button type="button" size="lg" disabled={!pieces || adding} onClick={addAll}>
          <ShoppingBag className="me-2 h-4 w-4" aria-hidden="true" />
          {adding ? tp("adding") : tp("addAll")}
        </Button>
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {plan.needs.map((need) => {
          const pick = need.pick;
          const on = Boolean(pick) && !excluded.has(need.id);
          const image = pick?.product.thumbnail || pick?.product.images?.[0];
          const copy = needCopy(need, input, plan.facts, tp);
          return (
            <li key={need.id} className={cn("flex gap-3 p-3.5 sm:p-4", pick && !on && "opacity-60")}>
              {pick ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={tp(on ? "removeItem" : "restoreItem", { v0: copy.title })}
                  onClick={() =>
                    setExcluded((prev) => {
                      const next = new Set(prev);
                      if (next.has(need.id)) next.delete(need.id);
                      else next.add(need.id);
                      return next;
                    })
                  }
                  className="-m-2.5 grid h-11 min-h-0 w-11 shrink-0 place-items-center self-start rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className={cn("grid h-5 w-5 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                    {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              ) : (
                <span className="-m-2.5 grid h-11 w-11 shrink-0 place-items-center self-start" aria-hidden="true"><span className="h-5 w-5 rounded-md border border-dashed border-border" /></span>
              )}
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted/50">
                {image ? <img src={image} alt="" width={56} height={56} loading="lazy" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <div className="font-semibold">
                    {copy.title}
                    {!need.essential && <span className="ms-2 text-xs font-normal text-muted-foreground">{tp("optional")}</span>}
                  </div>
                  {pick ? (
                    <div className="text-sm font-semibold tabular-nums">
                      {pick.quantity > 1 && <span className="font-normal text-muted-foreground">{pick.quantity} × </span>}
                      {formatIQD(pick.unitPrice * pick.quantity)}
                    </div>
                  ) : (
                    <div className="text-sm text-amber-600 dark:text-amber-400">{tp("unavailable")}</div>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{copy.target}</div>
                {pick && (
                  <Link href={`/products/${pick.product.slug}`} className="mt-1 block min-h-0 truncate text-sm text-primary hover:underline">
                    {pick.label}
                  </Link>
                )}
                <p className="mt-1 text-sm text-muted-foreground">{copy.why}</p>
              </div>
            </li>
          );
        })}
      </ul>

      {missing.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <span>
            {tp("missing", { v0: missing.map((n) => needCopy(n, input, plan.facts, tp).title).join(dir === "rtl" ? "، " : ", ") })}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => askWhatsApp(missing)}>
            <MessageCircle className="me-1.5 h-4 w-4" aria-hidden="true" />
            {tp("askWhatsApp")}
          </Button>
        </div>
      )}

      <Button type="button" size="lg" className="w-full" disabled={!pieces || adding} onClick={addAll}>
        <ShoppingBag className="me-2 h-4 w-4" aria-hidden="true" />
        {adding ? tp("adding") : tp("addAllWithTotal", { v0: formatIQD(total) })}
      </Button>

      <p className="text-xs text-muted-foreground">
        {tp("note")} {tp("moreDetail")}{" "}
        <Link href="/journey/full" className="underline">{tp("fullJourney")}</Link>
      </p>
    </div>
  );

  const steps = [stepTank, stepType, stepPlace, stepPlan];
  const isLast = state.step === steps.length - 1;

  return (
    <div dir={dir} className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:pt-10" ref={topRef}>
      <MetaTags
        title={tp("metaTitle")}
        description={tp("metaDescription")}
        keywords={[tp("metaKeywordA"), tp("metaKeywordB"), tp("metaKeywordC"), "AQUAVO"]}
      />

      <header className="mb-6 sm:mb-8">
        <h1 className="text-2xl font-bold sm:text-3xl">{tp("title")}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{tp("intro")}</p>
      </header>

      <ol className="mb-6 grid grid-cols-4 gap-1.5" aria-label={tp("stepsLabel")} data-tour="journey-progress">
        {STEP_KEYS.map((key, i) => {
          const title = tp(key);
          const reachable = i <= state.step || (i === state.step + 1 && canContinue);
          return (
            <li key={key}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => goTo(i)}
                aria-current={i === state.step ? "step" : undefined}
                className="flex w-full flex-col gap-1.5 text-start disabled:cursor-not-allowed"
              >
                <span className={cn("h-1.5 rounded-full", i <= state.step ? "bg-primary" : "bg-muted")} />
                <span className={cn("text-xs sm:text-sm", i === state.step ? "font-semibold" : "text-muted-foreground")}>
                  <span className="tabular-nums">{i + 1}.</span> {title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <figure className="overflow-hidden rounded-3xl border border-border bg-[#d9d9d7]">
            <img
              key={state.type}
              src={tankImage(state.type, 960)}
              srcSet={`${tankImage(state.type, 480)} 480w, ${tankImage(state.type, 960)} 960w`}
              sizes="(min-width: 1024px) 520px, 100vw"
              alt={tp("previewAlt", { v0: typeTitle(state.type) })}
              width={960}
              height={600}
              className="aspect-[16/10] w-full animate-in fade-in object-cover duration-500"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-3 text-sm">
              <span className="font-semibold">{typeTitle(state.type)}</span>
              <span className="tabular-nums text-muted-foreground">
                <Dims l={state.lengthCm} w={state.widthCm} h={state.heightCm} /> {tp("cm")} · {tp("previewWater", { v0: facts.waterLiters })}
              </span>
            </figcaption>
          </figure>
        </aside>

        <section aria-labelledby="planner-step-title" className="min-w-0">
          <h2 id="planner-step-title" className="mb-4 text-xl font-semibold">
            {tp(STEP_KEYS[state.step] ?? "stepTank")}
          </h2>
          {steps[state.step]}

          {state.step === 0 && state.needsTank && !selectedTank?.inStock && (
            <p className="mt-3 text-sm text-muted-foreground">
              {tp("pickAvailable")}
            </p>
          )}

          {!isLast && (
            <div className="mt-6 flex items-center justify-between gap-3">
              {state.step > 0 ? (
                <Button type="button" variant="ghost" onClick={() => goTo(state.step - 1)}>
                  {dir === "rtl" ? <ArrowRight className="me-1.5 h-4 w-4" aria-hidden="true" /> : <ArrowLeft className="me-1.5 h-4 w-4" aria-hidden="true" />}
                  {tp("back")}
                </Button>
              ) : (
                <span />
              )}
              <Button type="button" size="lg" disabled={!canContinue} onClick={() => goTo(state.step + 1)}>
                {state.step === 2 ? tp("seePlan") : tp("next")}
                {dir === "rtl" ? <ArrowLeft className="ms-1.5 h-4 w-4" aria-hidden="true" /> : <ArrowRight className="ms-1.5 h-4 w-4" aria-hidden="true" />}
              </Button>
            </div>
          )}
          {isLast && (
            <Button type="button" variant="ghost" className="mt-4" onClick={() => goTo(2)}>
              {dir === "rtl" ? <ArrowRight className="me-1.5 h-4 w-4" aria-hidden="true" /> : <ArrowLeft className="me-1.5 h-4 w-4" aria-hidden="true" />}
              {tp("back")}
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}

