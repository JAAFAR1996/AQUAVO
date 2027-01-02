import { isProductPurchasable } from "@shared/variant-commerce";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  Boxes,
  CircleGauge,
  Droplets,
  FileSearch,
  GraduationCap,
  Headphones,
  Heater,
  LayoutGrid,
  Lightbulb,
  ListChecks,
  PackageCheck,
  PackageSearch,
  Target,
  Truck,
  Utensils,
} from "lucide-react";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";

import { BackToTop } from "@/components/back-to-top";
import { MetaTags } from "@/components/seo/meta-tags";
import { HomeHero, type HomeHeroCopy } from "@/components/home/home-hero";
import { ArrowForward, useForwardHoverClass } from "@/components/ui/directional-icons";
import { useLocale } from "@/i18n/locale-context";
import { formatShippingFeeNumber, useShippingFee } from "@/contexts/shipping-fee-context";
import { formatLocalizedPrice } from "@/i18n/format";
import { PrecisionReveal } from "@/components/motion/precision-reveal";
import { fetchProducts } from "@/lib/api";
import { cardImage, cardImageSrcSet } from "@/lib/cloudinary";
import { SHOP_CATEGORY_LINKS } from "@/lib/product-category-links";
import { getProductDisplayIdentity } from "@/lib/product-display";
import { BUNDLE_GATEWAY_COPY, getBundleCopy } from "@/lib/bundle-copy";

const serviceFacts = [
  { icon: Truck, title: "facts.delivery", detail: "facts.deliveryDetail" },
  { icon: Banknote, title: "facts.payment", detail: "facts.paymentDetail" },
  { icon: PackageCheck, title: "facts.fee", detail: "facts.feeDetail" },
  { icon: Headphones, title: "facts.support", detail: "facts.supportDetail" },
] as const;

const categories = [
  { title: "categories.filters", description: "categories.filtersDesc", href: SHOP_CATEGORY_LINKS.filters, icon: CircleGauge },
  { title: "categories.heaters", description: "categories.heatersDesc", href: SHOP_CATEGORY_LINKS.heaters, icon: Heater },
  { title: "categories.lighting", description: "categories.lightingDesc", href: SHOP_CATEGORY_LINKS.lighting, icon: Lightbulb },
  { title: "categories.water", description: "categories.waterDesc", href: SHOP_CATEGORY_LINKS.waterTreatment, icon: Droplets },
  { title: "categories.food", description: "categories.foodDesc", href: SHOP_CATEGORY_LINKS.food, icon: Utensils },
  { title: "categories.tanks", description: "categories.tanksDesc", href: "/products", icon: Boxes },
] as const;

/** The six shapes of /designs, in its order. Listed here so the full design list stays out of the home bundle. */
export const HOME_DESIGN_SHAPES = ["lean", "center", "pair", "path", "tunnel", "arch"] as const;

const valuePoints = [
  { icon: Target, title: "why.focus.title", description: "why.focus.description" },
  { icon: LayoutGrid, title: "why.organized.title", description: "why.organized.description" },
  { icon: FileSearch, title: "why.clarity.title", description: "why.clarity.description" },
  { icon: ListChecks, title: "why.compare.title", description: "why.compare.description" },
  { icon: GraduationCap, title: "why.learning.title", description: "why.learning.description" },
] as const;

const guides = [
  { key: "guides.filter", href: "/guides/filter-choice" },
  { key: "guides.setup", href: "/guides/new-aquarium-setup-iraq" },
  { key: "guides.heater", href: "/guides/heater-choice" },
] as const;

const linkButton =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";

type HomeBundle = {
  id: string;
  slug: string;
  nameAr: string;
  descriptionAr: string;
  bundlePrice: number;
  inStock: boolean;
  requiresVariantSelection: boolean;
  items: Array<{ productId: string; quantity: number; required: boolean }>;
};

export default function Home() {
  const { t } = useTranslation("home");
  const { t: tPages } = useTranslation("pages");
  const { locale, dir, href } = useLocale();
  const shippingFeeLabel = formatShippingFeeNumber(useShippingFee());
  const bundleGatewayCopy = BUNDLE_GATEWAY_COPY[locale];
  const forwardHover = useForwardHoverClass();
  const heroCopy: HomeHeroCopy = {
    eyebrow: t("hero.eyebrow"),
    title: t("hero.title"),
    description: t("hero.description"),
    browse: t("hero.browse"),
    journey: t("hero.journey"),
    help: t("hero.help"),
    imageAlt: t("hero.imageAlt"),
    methodLabel: t("hero.methodLabel"),
    methodTitle: t("hero.methodTitle"),
  };
  // The first home product collection uses measured rolling 30-day views.
  const viewedProducts = useQuery({
    queryKey: ["products", "home-most-viewed", "30d"],
    queryFn: async () => {
      // The homepage displays only four sellable picks, not the full catalogue.
      // Fall back to the complete list if 12 candidates cannot supply all four,
      // preserving results when older or variant-only items are unavailable.
      const firstPage = await fetchProducts({ sortBy: "views", sortOrder: "desc", limit: 12 });
      if (firstPage.products.filter(isProductPurchasable).length >= 4) return firstPage;
      return fetchProducts({ sortBy: "views", sortOrder: "desc" });
    },
    staleTime: 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const bundles = useQuery<HomeBundle[]>({
    queryKey: ["growth-bundles", "home"],
    queryFn: async () => {
      const response = await fetch("/api/growth/bundles", { credentials: "include" });
      if (!response.ok) throw new Error("bundles_failed");
      return response.json();
    },
    staleTime: 60_000,
    retry: 1,
  });

  const storePicks = (viewedProducts.data?.products ?? []).filter(isProductPurchasable).slice(0, 4);
  const hasStorePicks = storePicks.length > 0;
  const isStorePicksLoading = viewedProducts.isLoading;
  const isStorePicksError = viewedProducts.isError;
  const availableBundles = (bundles.data ?? []).filter((bundle) => bundle.inStock);
  // Feature setup tasks first while keeping sold-out kits out of both home sections.
  const setupSlugs = ["cube-35-sponge-starter", "filter-media-starter"];
  const setupBundles = setupSlugs.flatMap((slug) => availableBundles.filter((bundle) => bundle.slug === slug));
  const beginnerBundles = [...setupBundles, ...availableBundles.filter((bundle) => !setupSlugs.includes(bundle.slug))].slice(0, 3);
  const solutionBundles = availableBundles.filter((bundle) => !bundle.requiresVariantSelection).slice(0, 3);

  return (
    <div className="flex-1 overflow-x-hidden bg-background text-foreground">
      <MetaTags title={t("meta.title")} description={t("meta.description")} />

      <main id="main-content" className="aq-home-content" dir={dir}>
        <HomeHero copy={heroCopy} dir={dir} />

        <section aria-label={t("guarantees")} className="border-b border-border bg-background">
          <PrecisionReveal stagger className="mx-auto grid max-w-7xl grid-cols-2 gap-px bg-border sm:grid-cols-4">
            {serviceFacts.map(({ icon: Icon, title, detail }) => (
              <div key={title} className="aq-trust-seal flex min-h-28 flex-col justify-center bg-background px-4 py-5 text-center sm:min-h-32">
                <Icon className="mx-auto mb-3 h-5 w-5 text-primary" aria-hidden="true" />
                <p className="text-sm font-bold text-foreground">{t(title)}</p>
                <p className="mt-1 text-xs leading-5 text-foreground/60">{t(detail, detail === "facts.feeDetail" ? { fee: shippingFeeLabel } : undefined)}</p>
              </div>
            ))}
          </PrecisionReveal>
        </section>

        <section aria-labelledby="home-most-viewed-title" className="border-b border-border bg-card">
          <PrecisionReveal stagger className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-primary">{t("picks.viewedEyebrow")}</p>
                <h2 id="home-most-viewed-title" className="mt-2 text-3xl font-bold text-foreground">{t("picks.viewedTitle")}</h2>
              </div>
              <Link href="/products" className="text-sm font-bold text-primary hover:underline">{t("picks.viewAll")}</Link>
            </div>

            {isStorePicksLoading ? (
              <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4" role="status" aria-label={t("picks.loading")}>
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="aspect-square animate-pulse bg-muted motion-reduce:animate-none" />
                    <div className="space-y-2 p-4">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-muted motion-reduce:animate-none" />
                      <div className="h-4 w-1/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
                    </div>
                  </div>
                ))}
                <span className="sr-only">{t("picks.loadingDetail")}</span>
              </div>
            ) : isStorePicksError ? (
              <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-border bg-background px-6 py-12 text-center">
                <AlertTriangle className="h-6 w-6 text-[#C97A2E]" aria-hidden="true" />
                <p className="max-w-md text-sm leading-6 text-muted-foreground">
                  {t("picks.error")}
                </p>
                <Link href="/products" className={`${linkButton} border border-primary/40 text-primary hover:bg-[#0B93A6]/10`}>
                  {t("picks.viewAll")}
                  <ArrowForward className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ) : hasStorePicks ? (
              <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {storePicks.map((product) => {
                  const productDisplay = getProductDisplayIdentity(product);
                  return (
                    <Link
                      key={product.id}
                      href={`/products/${product.slug}`}
                      className="aq-interactive-card overflow-hidden rounded-2xl border border-border bg-card hover:border-[#0B93A6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="aspect-square bg-card p-3 sm:p-5">
                        <img
                          src={cardImage(product.images[0]) || "/brand/aquavo-v2-icon.svg"}
                          srcSet={cardImageSrcSet(product.images[0])}
                          sizes="(max-width: 1023px) 50vw, 25vw"
                          alt={product.name}
                          width={360}
                          height={360}
                          loading="lazy"
                          decoding="async"
                          className="aq-product-image h-full w-full object-contain"
                        />
                      </div>
                      <div className="p-4">
                        <p className="min-h-4 truncate text-[10px] font-bold uppercase tracking-[0.08em] text-primary/75">
                          {productDisplay.brand ? <bdi dir="ltr">{productDisplay.brand}</bdi> : "\u00a0"}
                        </p>
                        <h3 className="line-clamp-2 min-h-11 text-sm font-bold leading-6 text-foreground">{productDisplay.name}</h3>
                        <p className="mt-2 text-sm font-bold text-primary">
                          {(product.price ?? 0) > 0 ? formatLocalizedPrice(product.price ?? 0, locale) : t("picks.seeDetails")}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-border bg-background px-6 py-12 text-center">
                <PackageSearch className="h-6 w-6 text-primary" aria-hidden="true" />
                <p className="max-w-md text-sm leading-6 text-muted-foreground">
                  {t("picks.empty")}
                </p>
                <Link href="/products" className={`${linkButton} border border-primary/40 text-primary hover:bg-[#0B93A6]/10`}>
                  {t("picks.viewAll")}
                  <ArrowForward className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            )}
          </PrecisionReveal>
        </section>

        {/* Each photo opens its own shape on /designs, which saves the visitor one step. */}
        <section aria-labelledby="home-designs-title" className="border-b border-border bg-background">
          <PrecisionReveal stagger className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:px-6 sm:py-20 lg:grid-cols-[0.8fr_1.6fr] lg:items-center lg:gap-14 lg:px-8">
            <div>
              <p className="text-sm font-bold text-primary">{t("designs.eyebrow")}</p>
              <h2 id="home-designs-title" className="mt-3 text-balance text-3xl font-bold leading-tight text-foreground sm:text-4xl">{t("designs.title")}</h2>
              <p className="mt-4 max-w-xl leading-7 text-muted-foreground">{t("designs.description")}</p>
              <div className="mt-6 hidden lg:block">
                <Link href="/designs" data-track="home_designs_all" className={`${linkButton} bg-primary text-white hover:bg-primary/90`}>
                  {t("designs.viewAll")}
                  <ArrowForward className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div>
              <ul className="grid !p-0 grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-6">
                {HOME_DESIGN_SHAPES.map((shape) => (
                  <li key={shape}>
                    <Link
                      href={`/designs#${shape}`}
                      data-track={`home_designs_${shape}`}
                      className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span className="block overflow-hidden rounded-2xl bg-muted">
                        <img
                          src={`/images/designs/cover-${shape}.webp`}
                          alt=""
                          width={560}
                          height={420}
                          loading="lazy"
                          decoding="async"
                          className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.025] motion-reduce:transform-none"
                        />
                      </span>
                      <span className="mt-2 block text-[15px] font-bold leading-6 text-foreground group-hover:text-primary sm:text-base">
                        {tPages(`designs.shapes.${shape}.name`)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-6 lg:hidden">
                <Link href="/designs" data-track="home_designs_all" className={`${linkButton} w-full bg-primary text-white hover:bg-primary/90 sm:w-auto`}>
                  {t("designs.viewAll")}
                  <ArrowForward className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </PrecisionReveal>
        </section>

        {/* These anchors already include the locale prefix and preserve native fragment navigation. */}
        <section aria-labelledby="bundle-gateway-title" className="border-b border-border bg-primary/[0.04]">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <h2 id="bundle-gateway-title" className="text-lg font-bold">{bundleGatewayCopy.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{bundleGatewayCopy.description}</p>
            <nav aria-label={bundleGatewayCopy.title} className="mt-4 flex flex-wrap gap-2">
              {beginnerBundles.map((bundle) => (
                <a
                  key={bundle.id}
                  href={href("/bundles") + "#" + bundle.slug}
                  className="inline-flex min-h-11 items-center rounded-full border border-primary/20 bg-background px-4 py-2 text-sm font-semibold transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {getBundleCopy(bundle.slug, locale, bundle.nameAr, bundle.descriptionAr).name}
                </a>
              ))}
              <a href={href("/bundles")} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {bundleGatewayCopy.all}
                <ArrowForward className="h-4 w-4" aria-hidden="true" />
              </a>
            </nav>
          </div>
        </section>

        <section className="bg-background">
          <PrecisionReveal stagger className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-bold text-primary">{t("categories.eyebrow")}</p>
            <h2 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">{t("categories.title")}</h2>
            <p className="mt-4 leading-7 text-muted-foreground">{t("categories.description")}</p>
          </div>

          <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map(({ title, description, href, icon: Icon }) => (
              <Link
                key={title}
                href={href}
                className="aq-interactive-card group flex min-h-40 items-start gap-4 rounded-2xl border border-border bg-card p-5 hover:border-[#0B93A6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="flex items-center gap-2 text-lg font-bold text-foreground">
                    {t(title)}
                    <ArrowForward className={`h-4 w-4 text-muted-foreground transition-transform ${forwardHover} group-hover:text-[#0B93A6]`} aria-hidden="true" />
                  </span>
                  <span className="mt-2 block text-sm leading-6 text-muted-foreground">{t(description)}</span>
                </span>
              </Link>
            ))}
          </div>
          </PrecisionReveal>
        </section>

        {solutionBundles.length > 0 && (
          <section className="border-y border-border bg-card">
            <PrecisionReveal stagger className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-sm font-bold text-primary">{t("solutions.eyebrow")}</p>
                  <h2 className="mt-2 text-3xl font-bold text-foreground">{t("solutions.title")}</h2>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("solutions.description")}</p>
                </div>
                <a href={href("/bundles")} className="text-sm font-bold text-primary hover:underline">{t("solutions.viewAll")}</a>
              </div>
              <div className="mt-8 grid gap-3 md:grid-cols-3">
                {solutionBundles.map((bundle) => {
                  const copy = getBundleCopy(bundle.slug, locale, bundle.nameAr, bundle.descriptionAr);
                  return (
                    <a
                      key={bundle.id}
                      href={href("/bundles") + "#" + bundle.slug}
                      className="aq-interactive-card group flex min-h-44 flex-col rounded-2xl border border-border bg-background p-5 hover:border-[#0B93A6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Boxes className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="text-xs font-semibold text-primary">{t("solutions.available")}</span>
                      </div>
                      <h3 className="mt-4 text-lg font-bold leading-7 text-foreground">{copy.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{copy.description}</p>
                      {copy.scope && <p className="mt-3 text-xs font-medium leading-6 text-foreground/80">{copy.scope}</p>}
                      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                        <span className="text-xs text-muted-foreground">{bundle.items.filter((item) => item.required).reduce((count, item) => count + Number(item.quantity), 0)} {t("solutions.parts")}</span>
                        <span className="text-base font-bold text-primary">{formatLocalizedPrice(bundle.bundlePrice, locale)}</span>
                      </div>
                    </a>
                  );
                })}
              </div>
            </PrecisionReveal>
          </section>
        )}

        <section className="bg-background">
          <PrecisionReveal stagger className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.75fr_1.25fr] lg:items-end lg:px-8">
            <div>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <BookOpen className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-6 text-sm font-bold text-primary">{t("guides.eyebrow")}</p>
              <h2 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">{t("guides.title")}</h2>
              <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
                {t("guides.description")}
              </p>
              <a href={href("/guides")} className={`${linkButton} mt-7 border border-primary/35 text-primary hover:bg-[#0B93A6]/10`}>
                {t("guides.viewAll")}
                <ArrowForward className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {guides.map((guide) => (
                <Link
                  key={guide.href}
                  href={guide.href}
                  className="aq-interactive-card group flex min-h-56 flex-col rounded-2xl border border-border bg-card p-5 hover:border-[#0B93A6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="text-xs font-bold text-primary">{t(`${guide.key}.eyebrow`)}</span>
                  <h3 className="mt-4 text-lg font-bold leading-7 text-foreground">{t(`${guide.key}.title`)}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{t(`${guide.key}.description`)}</p>
                  <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-bold text-primary">
                    {t("guides.open")}
                    <ArrowForward className={`h-4 w-4 transition-transform ${forwardHover}`} aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </PrecisionReveal>
        </section>

        <section className="border-t border-border bg-card">
          <PrecisionReveal stagger className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-bold text-primary">{t("why.eyebrow")}</p>
              <h2 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">{t("why.title")}</h2>
            </div>

            <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {valuePoints.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-border bg-background p-5"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-bold leading-6 text-foreground">{t(title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(description)}</p>
                </div>
              ))}
            </div>
          </PrecisionReveal>
        </section>

        <section className="border-t border-border bg-muted text-foreground">
          <PrecisionReveal className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div>
              <p className="text-sm font-bold text-foreground/80">{t("cta.eyebrow")}</p>
              <h2 className="mt-2 text-2xl font-bold sm:text-3xl">{t("cta.title")}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("cta.description")}</p>
            </div>
            <Link href="/contact" className={`${linkButton} shrink-0 bg-primary text-white hover:bg-primary/90`}>
              {t("cta.button")}
              <ArrowForward className="h-4 w-4" aria-hidden="true" />
            </Link>
          </PrecisionReveal>
        </section>
      </main>
      <BackToTop />
    </div>
  );
}
