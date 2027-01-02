/**
 * /designs — the layout picker AQUAVO sends to customers.
 *
 * There are hundreds of designs, far more than anyone can compare. So the page asks one easy
 * question at a time: which of six shapes, then which of its six hand-picked designs.
 * Whoever wants more opens the rest of that shape twelve at a time. Three picks at most.
 * The choice leaves as a WhatsApp message whose link reopens the same choice, so both
 * sides look at the same pictures.
 *
 * Shapes live in the hash (/designs#path) so Back works and one shape can be sent
 * on its own. Sending is not an order, and the page says so.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronLeft, ChevronRight, MessageCircle, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { MetaTags } from "@/components/seo/meta-tags";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { WhatsAppLink } from "@/components/whatsapp-link";
import {
  cleanPicks,
  DESIGN_SHAPES,
  designPhoto as photo,
  MAX_PICKS,
  MORE_STEP,
  PICKED_PER_SHAPE,
  shapeOf,
  TANK_LENGTHS,
  type DesignId,
  type DesignShapeKey,
  type TankDesign,
  type TankLength,
} from "@/data/tank-designs";
import { useLocale } from "@/i18n/locale-context";
import { cn } from "@/lib/utils";

const STORE_KEY = "aquavo_designs";
const SITE = "https://www.aquavoiq.com";
const PLACES: ReadonlyArray<{ key: "home" | "office" | "cafe"; shape: DesignShapeKey }> = [
  { key: "home", shape: "lean" },
  { key: "office", shape: "center" },
  { key: "cafe", shape: "path" },
];

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const solid = `inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--aqv-primary-dark-shade)] font-bold text-white hover:brightness-110 ${focusRing}`;
const KINDS = ["all", "wood", "green"] as const;
type Kind = (typeof KINDS)[number];
/** A type filter is only worth showing when both sides of it have something to choose from. */
const FILTER_MIN = 6;

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

interface Saved {
  picks: DesignId[];
  length?: TankLength;
}

/** A link's choice wins over what this phone remembers: it is what the sender meant to show. */
function readStart(): Saved & { fromLink: boolean } {
  const linked = cleanPicks((new URLSearchParams(window.location.search).get("p") ?? "").split("-"));
  if (linked.length > 0) return { picks: linked, fromLink: true };
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "{}");
    if (saved && typeof saved === "object") {
      const { picks, length } = saved as { picks?: unknown; length?: unknown };
      return {
        picks: cleanPicks(Array.isArray(picks) ? picks : []),
        length: TANK_LENGTHS.find((option) => option === length),
        fromLink: false,
      };
    }
  } catch {
    // Private mode or damaged storage: start empty.
  }
  return { picks: [], fromLink: false };
}

export default function DesignsPage() {
  const { t } = useTranslation("pages");
  const { dir, href } = useLocale();
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const shapeIndex = DESIGN_SHAPES.findIndex((item) => item.key === hash);
  const shape = shapeIndex < 0 ? undefined : DESIGN_SHAPES[shapeIndex];
  const nextShape = DESIGN_SHAPES[(shapeIndex + 1) % DESIGN_SHAPES.length];

  const [start] = useState(readStart);
  const [picks, setPicks] = useState<DesignId[]>(start.picks);
  const [length, setLength] = useState<TankLength | undefined>(start.length);
  const [reviewing, setReviewing] = useState(start.fromLink);
  const [full, setFull] = useState(false);
  const [kind, setKind] = useState<Kind>("all");
  const [opened, setOpened] = useState<Partial<Record<DesignShapeKey, number>>>({});
  const [zoom, setZoom] = useState<DesignId | null>(null);
  const restRef = useRef<HTMLUListElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownShape = useRef(hash);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({ picks, length }));
    } catch {
      // The page works without remembering.
    }
  }, [picks, length]);

  useEffect(() => {
    if (shownShape.current === hash) return;
    shownShape.current = hash;
    setFull(false);
    setZoom(null);
    window.scrollTo({ top: 0, behavior: "instant" });
    titleRef.current?.focus({ preventScroll: true });
  }, [hash]);

  // The bar covers the bottom of the page, footer included, so the page grows by its height.
  const hasPicks = picks.length > 0;
  useEffect(() => {
    if (!hasPicks) return;
    const before = document.body.style.paddingBottom;
    document.body.style.paddingBottom = "calc(4.5rem + env(safe-area-inset-bottom))";
    return () => {
      document.body.style.paddingBottom = before;
    };
  }, [hasPicks]);

  const greens = shape ? shape.designs.filter((design) => design.green).length : 0;
  const canFilter = shape ? greens >= FILTER_MIN && shape.designs.length - greens >= FILTER_MIN : false;
  const matching = shape ? shape.designs.filter((design) => !canFilter || kind === "all" || design.green === (kind === "green")) : [];
  const shownCount = Math.min(matching.length, PICKED_PER_SHAPE + (shape ? opened[shape.key] ?? 0 : 0));
  const first = matching.slice(0, PICKED_PER_SHAPE);
  const rest = matching.slice(PICKED_PER_SHAPE, shownCount);
  const zoomIndex = matching.findIndex((design) => design.id === zoom);

  const showMore = () => {
    if (!shape) return;
    const from = rest.length;
    setOpened({ ...opened, [shape.key]: (opened[shape.key] ?? 0) + MORE_STEP });
    // Keyboard and screen-reader users continue at the first new design, not after the last one.
    requestAnimationFrame(() => restRef.current?.children[from]?.querySelector("button")?.focus({ preventScroll: true }));
  };
  const step = (by: number) => {
    const next = matching[zoomIndex + by];
    if (!next || !shape) return;
    // Keep the page behind in step, so closing lands on a design that is on the page.
    if (zoomIndex + by >= shownCount) setOpened({ ...opened, [shape.key]: (opened[shape.key] ?? 0) + MORE_STEP });
    setZoom(next.id);
  };

  const nameOf = (id: DesignId) => t(id.startsWith("b") ? "designs.bonsai" : "designs.forest", { number: id.slice(1) });
  const toggle = (id: DesignId) => {
    if (picks.includes(id)) {
      const left = picks.filter((item) => item !== id);
      setPicks(left);
      setFull(false);
      if (left.length === 0) setReviewing(false);
    } else if (picks.length >= MAX_PICKS) {
      setFull(true);
    } else {
      setPicks([...picks, id]);
      setFull(false);
    }
  };

  const message = [
    t("designs.message.hello"),
    ...picks.map((id) => `${nameOf(id)} (${t(`designs.shapes.${shapeOf(id)}.name`)})`),
    length === "none" ? t("designs.lengths.none") : length && t("designs.message.length", { value: t(`designs.lengths.${length}`) }),
    `${SITE}${href("/designs")}?p=${picks.join("-")}`,
  ].filter(Boolean).join("\n");

  const pickButton = (design: TankDesign, className: string) => {
    const on = picks.includes(design.id);
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-label={`${t(on ? "designs.chosen" : "designs.choose")}, ${nameOf(design.id)}`}
        data-track={`designs_pick_${design.id}`}
        onClick={() => toggle(design.id)}
        className={cn(className, on ? solid : `inline-flex items-center justify-center gap-2 rounded-lg border-2 border-primary bg-card font-bold hover:bg-primary/10 ${focusRing}`)}
      >
        {on && <Check className="h-4 w-4" aria-hidden="true" />}
        {t(on ? "designs.chosen" : "designs.choose")}
      </button>
    );
  };

  return (
    <div className="flex-1 bg-background text-foreground" dir={dir}>
      <MetaTags title={t("designs.title")} description={t("designs.metaDescription")} image={`${SITE}/images/designs/og.jpg`} noIndex />

      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-12 pt-5 sm:px-6 sm:pt-9">
        <header className="max-w-2xl">
          {/* Focused by script only, so the site-wide focus ring would just look like a box around the title. */}
          <h1 ref={titleRef} tabIndex={-1} style={{ boxShadow: "none" }} className="text-3xl font-bold leading-tight !outline-none sm:text-4xl">
            {shape ? t(`designs.shapes.${shape.key}.name`) : t("designs.title")}
          </h1>
          <p className="mt-2 text-base leading-7 text-muted-foreground sm:text-lg">
            {shape ? t(`designs.shapes.${shape.key}.note`) : t("designs.intro")}
          </p>
        </header>

        {!shape && (
          <>
            <ul className="mt-5 grid !p-0 grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">
              {DESIGN_SHAPES.map((item, index) => (
                <li key={item.key}>
                  <a href={`#${item.key}`} data-track={`designs_shape_${item.key}`} className={`block overflow-hidden rounded-xl border border-border bg-card hover:border-primary/60 ${focusRing}`}>
                    <img src={`/images/designs/cover-${item.key}.webp`} alt="" width={560} height={420} className="aspect-[4/3] w-full object-cover" fetchPriority={index < 2 ? "high" : undefined} />
                    <span className="block px-3 py-2.5">
                      <span className="block text-[15px] font-bold leading-6 sm:text-lg">{t(`designs.shapes.${item.key}.name`)}</span>
                      <span className="block text-[13px] leading-5 text-muted-foreground">{t("designs.total", { total: item.designs.length })}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            <section className="mt-9" aria-labelledby="designs-place">
              <h2 id="designs-place" className="text-xl font-bold">{t("designs.place.title")}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {PLACES.map((place) => (
                  <a key={place.key} href={`#${place.shape}`} data-track={`designs_place_${place.key}`} className={`inline-flex min-h-11 items-center rounded-lg border border-primary/40 bg-card px-4 text-[15px] font-bold hover:border-primary ${focusRing}`}>
                    {t(`designs.place.${place.key}`)}
                  </a>
                ))}
              </div>
            </section>

            <section className="mt-10 border-t border-border pt-7" aria-labelledby="designs-after">
              <h2 id="designs-after" className="text-xl font-bold">{t("designs.after.title")}</h2>
              <ol className="mt-3 grid !p-0 gap-3 text-base leading-7 md:grid-cols-3 md:gap-6">
                {(["one", "two", "three"] as const).map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span className="font-interface text-lg font-bold leading-7 text-primary" aria-hidden="true">{index + 1}</span>
                    <span>{t(`designs.after.${step}`)}</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        {shape && (
          <>
            <nav aria-label={t("designs.shapesNav")} className="sticky top-16 z-20 -mx-4 mt-4 border-b border-border bg-background sm:mx-0">
              <div className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] sm:px-0">
                <a href="#all" className={`inline-flex min-h-11 flex-none items-center rounded-lg border border-border bg-card px-3.5 text-sm font-bold ${focusRing}`}>{t("designs.all")}</a>
                {DESIGN_SHAPES.map((item) => {
                  const current = item.key === shape.key;
                  return (
                    <a
                      key={item.key}
                      href={`#${item.key}`}
                      aria-current={current ? "page" : undefined}
                      ref={current ? (node) => node?.scrollIntoView?.({ block: "nearest", inline: "center" }) : undefined}
                      className={cn("inline-flex min-h-11 flex-none items-center rounded-lg border px-3.5 text-sm font-bold", focusRing, current ? "border-[var(--aqv-primary-dark-shade)] bg-[var(--aqv-primary-dark-shade)] text-white" : "border-border bg-card")}
                    >
                      {t(`designs.shapes.${item.key}.name`)}
                    </a>
                  );
                })}
              </div>
            </nav>

            {canFilter && (
              <fieldset className="mt-4">
                <legend className="sr-only">{t("designs.more.filter")}</legend>
                <div className="flex gap-2">
                  {KINDS.map((option) => (
                    <label key={option} className="relative cursor-pointer">
                      <input type="radio" name="design-kind" value={option} checked={kind === option} onChange={() => setKind(option)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                      <span className="flex min-h-11 items-center border-b-2 border-transparent px-2 text-[15px] font-bold text-muted-foreground peer-checked:border-primary peer-checked:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary">{t(`designs.more.${option}`)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <ul className="mt-4 grid !p-0 gap-4 md:grid-cols-2 md:gap-5">
              {first.map((design, index) => (
                <li key={design.id} className={cn("overflow-hidden rounded-xl border bg-card", picks.includes(design.id) ? "border-primary ring-2 ring-primary" : "border-border")}>
                  <img
                    src={photo(design.id)}
                    srcSet={design.picked ? `${photo(design.id, true)} 560w, ${photo(design.id)} ${design.width}w` : undefined}
                    sizes="(min-width: 768px) 480px, 100vw"
                    width={design.width}
                    height={design.height}
                    alt={`${t(`designs.shapes.${shape.key}.name`)}, ${nameOf(design.id)}`}
                    loading={index > 1 ? "lazy" : undefined}
                    decoding="async"
                    className="h-auto w-full bg-card md:aspect-[3/2] md:object-contain"
                  />
                  <div className="flex items-center justify-between gap-3 p-3">
                    <span className="text-base font-bold">{nameOf(design.id)}</span>
                    {pickButton(design, "min-h-12 min-w-32 px-4 text-[15px]")}
                  </div>
                </li>
              ))}
            </ul>

            {rest.length > 0 && (
              <section className="mt-8" aria-labelledby="designs-rest">
                <h2 id="designs-rest" className="text-xl font-bold">{t("designs.more.rest")}</h2>
                <ul ref={restRef} className="mt-3 grid !p-0 grid-cols-2 gap-3 md:grid-cols-4">
                  {rest.map((design) => (
                    <li key={design.id} className={cn("flex flex-col overflow-hidden rounded-xl border bg-card", picks.includes(design.id) ? "border-primary ring-2 ring-primary" : "border-border")}>
                      <button type="button" onClick={() => setZoom(design.id)} aria-label={t("designs.more.open", { name: nameOf(design.id) })} className={`block w-full ${focusRing}`}>
                        <img src={photo(design.id)} alt="" width={design.width} height={design.height} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                      </button>
                      <div className="grid gap-2 p-2">
                        <span className="text-sm font-bold">{nameOf(design.id)}</span>
                        {pickButton(design, "min-h-11 w-full px-2 text-sm")}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="mt-6 flex flex-col items-center gap-2">
              {shownCount < matching.length && (
                <button type="button" data-track={`designs_more_${shape.key}`} onClick={showMore} className={`min-h-13 w-full rounded-lg border-2 border-primary bg-card px-6 text-base font-bold hover:bg-primary/10 sm:w-auto sm:min-w-72 ${focusRing}`}>
                  {t("designs.more.button")}
                </button>
              )}
              <p role="status" className="text-sm text-muted-foreground">{t("designs.more.count", { shown: shownCount, total: matching.length })}</p>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <a href={`#${nextShape.key}`} className={`flex items-center gap-3 overflow-hidden rounded-xl border border-border bg-card pe-4 hover:border-primary/60 ${focusRing}`}>
                <img src={`/images/designs/cover-${nextShape.key}.webp`} alt="" width={560} height={420} loading="lazy" className="h-20 w-[107px] flex-none object-cover" />
                <span><span className="block text-sm text-muted-foreground">{t("designs.next")}</span><span className="block text-base font-bold">{t(`designs.shapes.${nextShape.key}.name`)}</span></span>
              </a>
              <WhatsAppLink source="designs" message={t("designs.otherMessage")} className={`flex min-h-20 items-center gap-3 rounded-xl border border-border bg-card px-4 text-base font-bold hover:border-primary/60 ${focusRing}`}>
                <MessageCircle className="h-5 w-5 flex-none text-primary" aria-hidden="true" />
                {t("designs.other")}
              </WhatsAppLink>
            </div>
          </>
        )}

        <p className="mt-10 max-w-3xl border-t border-border pt-4 text-[13px] leading-6 text-muted-foreground">{t("designs.credit")}</p>
      </main>

      {hasPicks && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(11,30,40,0.1)]">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex flex-none gap-1.5" aria-hidden="true">
              {Array.from({ length: MAX_PICKS }, (_, slot) => picks[slot]
                ? <img key={slot} src={photo(picks[slot], true)} alt="" className="h-12 w-12 rounded-md object-cover" />
                : <span key={slot} className="h-12 w-12 rounded-md border-2 border-dashed border-border" />)}
            </div>
            <p role="status" className="flex-1 text-sm font-bold leading-5">
              {full ? t("designs.limit", { max: MAX_PICKS }) : <span className="sr-only">{t("designs.count", { picked: picks.length, max: MAX_PICKS })}</span>}
            </p>
            <button type="button" data-track="designs_review" onClick={() => setReviewing(true)} className={`${solid} min-h-12 px-6 text-base`}>{t("designs.proceed")}</button>
          </div>
        </div>
      )}

      <Sheet open={zoomIndex >= 0} onOpenChange={(open) => { if (!open) setZoom(null); }}>
        <SheetContent side="bottom" dir={dir} className="max-h-[94dvh] overflow-y-auto rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-start">
          {zoomIndex >= 0 && (
            <div className="mx-auto max-w-2xl">
              <SheetTitle className="flex min-h-10 items-center text-xl font-bold ltr:pe-12 rtl:ps-12">{nameOf(matching[zoomIndex].id)}</SheetTitle>
              <SheetDescription className="sr-only">{t("designs.more.count", { shown: zoomIndex + 1, total: matching.length })}</SheetDescription>
              <img src={photo(matching[zoomIndex].id)} alt={`${t(`designs.shapes.${shapeOf(matching[zoomIndex].id)}.name`)}, ${nameOf(matching[zoomIndex].id)}`} width={matching[zoomIndex].width} height={matching[zoomIndex].height} className="mt-3 max-h-[62dvh] w-full rounded-lg object-contain" />
              <div className="mt-4 flex gap-2">
                <button type="button" aria-label={t("designs.more.previous")} disabled={zoomIndex === 0} onClick={() => step(-1)} className={`grid h-13 w-13 flex-none place-items-center rounded-lg border border-border bg-card disabled:opacity-40 ${focusRing}`}>
                  <ChevronLeft className="h-6 w-6 rtl:rotate-180" aria-hidden="true" />
                </button>
                {pickButton(matching[zoomIndex], "min-h-13 flex-1 px-4 text-base")}
                <button type="button" aria-label={t("designs.more.next")} disabled={zoomIndex === matching.length - 1} onClick={() => step(1)} className={`grid h-13 w-13 flex-none place-items-center rounded-lg border border-border bg-card disabled:opacity-40 ${focusRing}`}>
                  <ChevronRight className="h-6 w-6 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>
              {full && <p role="alert" className="mt-3 text-center text-sm font-bold">{t("designs.limit", { max: MAX_PICKS })}</p>}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={reviewing && hasPicks} onOpenChange={setReviewing}>
        <SheetContent side="bottom" dir={dir} className="max-h-[92dvh] overflow-y-auto rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-start">
          <div className="mx-auto max-w-xl">
            <SheetTitle className="text-2xl font-bold ltr:pe-12 rtl:ps-12">{t("designs.review.title")}</SheetTitle>
            <SheetDescription className="mt-1 text-[15px] leading-6 ltr:pe-12 rtl:ps-12">{t("designs.review.note")}</SheetDescription>

            <ul className="mt-5 grid !p-0 grid-cols-3 gap-2.5">
              {picks.map((id) => (
                <li key={id} className="relative">
                  <img src={photo(id, true)} alt={t(`designs.shapes.${shapeOf(id)}.name`)} className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <button type="button" onClick={() => toggle(id)} aria-label={t("designs.remove", { name: nameOf(id) })} className={`absolute end-0 top-0 grid h-11 w-11 place-items-center rounded-lg ${focusRing}`}>
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--aqv-bg-dark)] text-white"><X className="h-4 w-4" aria-hidden="true" /></span>
                  </button>
                  <span className="mt-1 block text-sm font-bold">{nameOf(id)}</span>
                </li>
              ))}
            </ul>

            <fieldset className="mt-6">
              <legend className="text-base font-bold">{t("designs.review.length")}</legend>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {TANK_LENGTHS.map((option) => (
                  <label key={option} className="relative cursor-pointer">
                    <input type="radio" name="tank-length" value={option} checked={length === option} onChange={() => setLength(option)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                    <span className="flex min-h-11 items-center rounded-lg border border-border bg-card px-3.5 text-[15px] font-bold peer-checked:border-[var(--aqv-primary-dark-shade)] peer-checked:bg-[var(--aqv-primary-dark-shade)] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2">{t(`designs.lengths.${option}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <WhatsAppLink source="designs" message={message} data-track="designs_send" className={`${solid} mt-6 min-h-14 w-full text-lg`}>
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              {t("designs.review.send")}
            </WhatsAppLink>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("designs.review.photo")} {t("designs.after.three")}</p>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
