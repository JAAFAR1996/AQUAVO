import { isVariantActive, isVariantPurchasable, isVariantComingSoon } from "@shared/variant-commerce";
import { getVariantGallery } from "@/lib/variant-gallery";
import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { type Product, type ProductVariant } from "@/types";
import { fetchProductBySlug, fetchProductVariants } from "@/lib/api";
import { getEmbeddedProduct } from "@/lib/embedded-product";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { DynamicButton } from "@/components/ui/dynamic-button";
import { Badge } from "@/components/ui/badge";
import { formatNumber, formatPrice } from "@/lib/format";
import { productChoiceFacts } from "@/lib/product-choice-facts";
import { ProductChoiceSummary } from "@/components/products/product-choice-summary";
import { ProductInformationSection } from "@/components/products/product-information-section";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ShoppingCart, Star, Truck, RotateCcw, Shield, Info, Heart, Share2, Leaf, Check, Package, FileText, ExternalLink, Clock, Banknote, Loader2 } from "lucide-react";
import { useCart } from "@/contexts/cart-context";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { CompareButton } from "@/components/products/product-comparison";
import { useToast } from "@/hooks/use-toast";
import { useProductView } from "@/hooks/use-product-view";
import { trackProductChoice } from "@/lib/product-choice-tracking";
import { ProductReviews } from "@/components/products/product-reviews";
import { ProductImageGallery } from "@/components/products/product-image-gallery";
import { productTransitionName } from "@/lib/motion/card-transition";
import { Product3DViewer } from "@/components/products/product-3d-viewer";
import { ExplodedProductView } from "@/components/products/exploded-product-view";
import { FrequentlyBoughtTogether } from "@/components/products/frequently-bought-together";
import { ProductVariantSelector } from "@/components/products/product-variant-selector";
import { EmbeddedVariantSelector } from "@/components/products/embedded-variant-selector";
import { VolcanicSizeOptions } from "@/components/products/volcanic-size-options";
import { MultiDimensionVariantSelector } from "@/components/products/multi-dimension-variant-selector";
import { ProductSpecificationsTable } from "@/components/products/product-specifications-table";
// bidi(): hyphenated ranges reverse inside RTL copy ("50-150" read as "150-50").
// Applied to text on its way to the screen only — never to analytics, share text
// or meta, which are machine-read. See shared/i18n/bidi.ts.
import { isolateNumericRanges as bidi } from "@shared/i18n/bidi";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Link } from "wouter";
import { GuideLinksSection } from "@/components/seo/guide-links-section";

import { BackToTop } from "@/components/back-to-top";
import { MetaTags } from "@/components/seo/meta-tags";
import { buildProductSeoMeta } from "@shared/product-seo";
import { fetchFrequentlyBoughtTogether, fetchSimilarProducts } from "@/lib/recommendations";
import { ProductCard } from "@/components/products/product-card";
import { isWoodMonthEndSale, WoodSaleCountdown } from "@/components/products/wood-sale-countdown";
import { ttqViewContent } from "@/lib/tiktok-pixel";
import { metaTrackViewContent } from "@/lib/meta-pixel";
import { trackViewItem } from "@/lib/analytics";
import { phTrackViewContent, phTrackWhatsAppClick } from "@/lib/posthog";
import { DELIVERY_DAYS } from "@/lib/constants/shipping";
import { WhatsAppLink } from "@/components/whatsapp-link";
import { CustomTankRequest, isGlassTankProduct } from "@/components/products/custom-tank-request";
import { FoodProductFacts, foodComparisonCopy } from "@/components/products/food-choice-guide";
import { areFoodAlternatives, getFoodProfile } from "@shared/food-choice";
import { useTranslation } from "react-i18next";
import { useLocale } from "@/i18n/locale-context";
import { localizeCategoryName } from "@shared/i18n/categories";
import { formatIQD } from "@/lib/utils";
import { getProductDisplayIdentity, isSoldByKilogram } from "@/lib/product-display";
import { getProductPriceDisplay } from "@/lib/product-pricing";
import { isProductComingSoon } from "@shared/product-availability";
import { useShippingFee } from "@/contexts/shipping-fee-context";
import { deliveryFeeForOrder, FREE_DELIVERY_OVER_IQD } from "@shared/store-policy";
import { productIntro, visibleProductSpecs } from "@/lib/product-decision";

interface Product3DMeta {
  src: string;
  poster?: string;
  label?: string;
  pieceCode?: string;
}

function readProduct3DMeta(specifications: Product["specifications"] | undefined): Product3DMeta | null {
  const rawMeta = (specifications as Record<string, unknown> | undefined)?.__model3d;
  if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
    return null;
  }

  const meta = rawMeta as Record<string, unknown>;
  if (typeof meta.src !== "string" || meta.src.trim().length === 0) {
    return null;
  }

  return {
    src: meta.src,
    poster: typeof meta.poster === "string" ? meta.poster : undefined,
    label: typeof meta.label === "string" ? meta.label : undefined,
    pieceCode: typeof meta.pieceCode === "string" ? meta.pieceCode : undefined,
  };
}

export default function ProductDetails() {
  const { t } = useTranslation("product");
  const { locale, dir } = useLocale();
  const params = useParams();
  const slug = params.slug;
  const [, setLocation] = useLocation();
  const { addItem } = useCart();
  const shippingFee = useShippingFee();
  const { toast } = useToast();
  const [quantity, setQuantity] = useState(1);
  const [isAddedToCart, setIsAddedToCart] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const addPendingRef = useRef(false);
  const recordedChoices = useRef(new Set<string>());
  const primaryAddRef = useRef<HTMLDivElement>(null);
  const [isPrimaryAddPastViewport, setIsPrimaryAddPastViewport] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const el = event.target;
      setIsEditingText(el instanceof HTMLElement && (el.matches("input,textarea,[contenteditable='true']") || !!el.closest("[contenteditable='true']")));
    };
    const onBlur = () => {
      requestAnimationFrame(() => {
        const el = document.activeElement;
        setIsEditingText(el instanceof HTMLElement && (el.matches("input,textarea,[contenteditable='true']") || !!el.closest("[contenteditable='true']")));
      });
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, []);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  // Unique hero name so a card → PDP shared-image transition can target this
  // product's main image. Inert unless a view transition is actually running.
  const heroTransitionName = slug ? productTransitionName(slug) : undefined;

  // The server already read this product to build the page's title, meta
  // description and Product schema, and now ships it in the HTML. Starting
  // from that removes a full round trip on first load — and, because the
  // variants / similar / frequently-bought queries are gated on `product`,
  // it starts those ~600ms earlier too.
  const embedded = getEmbeddedProduct(slug);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => fetchProductBySlug(slug!),
    enabled: !!slug,
    initialData: embedded?.product,
    // Embedded SSR data is useful for first paint, but live price/stock must
    // always reconcile immediately after mount and whenever the tab regains focus.
    initialDataUpdatedAt: embedded?.renderedAt,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  useProductView(isError ? undefined : product?.id);

  // Related products are rendered by <RecommendationsSection/> below (dedicated
  // endpoints). The previous full-catalog fetch here was unused dead code and is removed.

  // Fetch product variants (related sizes) - for legacy products without embedded variants
  const { data: legacyVariants = [] } = useQuery({
    queryKey: ["product-variants", slug],
    queryFn: () => fetchProductVariants(slug!),
    enabled: !!slug && !!product && !product.hasVariants,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  // Show the compact action only after the main purchase control has actually
  // scrolled above the viewport. It must never compete with the primary CTA.
  useEffect(() => {
    const el = primaryAddRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setIsPrimaryAddPastViewport(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      // The root reaches far below the screen, so the only change ever reported is "scrolled above it".
      // Without that, a quick flick from below the fold to past the button was never noticed.
    }, { threshold: 0, rootMargin: "0px 0px 100000px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [product?.id]);

  // While the buy button itself is on screen, the floating chat button steps aside on phones.
  useEffect(() => {
    const el = primaryAddRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const root = document.documentElement;
    const observer = new IntersectionObserver(([entry]) => {
      root.toggleAttribute("data-buy-in-view", Boolean(entry?.isIntersecting));
    }, { threshold: 0 });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.removeAttribute("data-buy-in-view");
    };
  }, [product?.id]);

  // Use embedded variants if available, otherwise use legacy
  const hasEmbeddedVariants = Boolean(product?.hasVariants);
  const activeVariants = product?.variants?.filter(isVariantActive) ?? [];

  // Customers explicitly select a size; do not add an unrequested SKU.
  // Reconcile a prior selection against fresh server prices and inventory.
  useEffect(() => {
    if (!hasEmbeddedVariants || !product?.variants?.length) {
      setSelectedVariant(null);
      return;
    }
    setSelectedVariant((current) => current
      ? (product.variants!.find((variant) => variant.id === current.id && isVariantActive(variant)) ?? null)
      : null);
  }, [product?.id, hasEmbeddedVariants, product?.variants]);

  const requiresVariantSelection = Boolean(hasEmbeddedVariants && !selectedVariant);
  const priceDisplay = getProductPriceDisplay(product, selectedVariant);
  const displayPrice = priceDisplay.price ?? 0;

  // Tracks which productId has already fired ViewContent — prevents double-fire
  // caused by displayPrice changing when selectedVariant initializes after product loads.
  const viewContentFiredForId = useRef<string | null>(null);

  // ViewContent: fires once per product, after variant price is resolved
  useEffect(() => {
    // For products with embedded variants, wait until selectedVariant is set
    const variantReady = !hasEmbeddedVariants || selectedVariant !== null;
    if (!product || displayPrice <= 0 || !variantReady) return;
    if (viewContentFiredForId.current === product.id) return;
    viewContentFiredForId.current = product.id;

    ttqViewContent({
      id: product.id,
      name: product.name,
      category: product.category,
      price: Number(displayPrice),
      brand: product.brand,
      description: product.description,
    });
    metaTrackViewContent({
      productId: product.id,
      productName: product.name,
      priceIQD: Number(displayPrice),
      category: product.category,
    });
    trackViewItem({
      id: product.id,
      name: product.name,
      price: Number(displayPrice),
      category: product.category,
    });
    phTrackViewContent({
      id: product.id,
      name: product.name,
      category: product.category,
      brand: product.brand,
      price: Number(displayPrice),
      available: (product.stock ?? 0) > 0,
    });
  }, [product?.id, displayPrice, hasEmbeddedVariants, selectedVariant?.id]);

  const displayOriginalPrice = priceDisplay.originalPrice;
  const woodSaleActive = product ? isWoodMonthEndSale(product) : false;
  const displayStock = selectedVariant?.stock ?? product?.stock ?? 0;
  const isComingSoon = isVariantComingSoon(selectedVariant) || isProductComingSoon(product);
  const isOutOfStock = hasEmbeddedVariants
    ? !selectedVariant || !isVariantPurchasable(selectedVariant)
    : (product?.stock ?? 0) <= 0;
  const displayModel = selectedVariant?.specifications?.['الموديل'] ?? product?.specifications?.['الموديل'];
  const product3DMeta = readProduct3DMeta(product?.specifications);
  const exactPieceCode = product3DMeta?.pieceCode ?? product3DMeta?.label;
  // أي منتج لديه سعر أكبر من صفر يمكن شراؤه
  const isPurchasableBrand = true; // Removed brand restriction — all brands are available
  const hasPrice = displayPrice > 0;
  const canPurchase = !requiresVariantSelection && !isOutOfStock && hasPrice && !isComingSoon
    && (hasEmbeddedVariants ? isVariantPurchasable(selectedVariant, quantity) : quantity <= displayStock);
  const galleryImages = product ? getVariantGallery(product, selectedVariant, hasEmbeddedVariants ? activeVariants : undefined) : [];

  useEffect(() => {
    setQuantity(current => Math.min(current, Math.max(1, displayStock)));
  }, [selectedVariant?.id, displayStock]);

  const handleAddToCart = () => {
    if (product && canPurchase) {
      // IMPORTANT: Always use the BASE product ID for cart API
      // The variant-specific ID (e.g. "yxl-003-small") doesn't exist in DB
      const variantLabel = selectedVariant?.label || "";
      const variantId = selectedVariant?.id || "";
      const productToAdd = selectedVariant
        ? {
          ...product,
          name: product.name,
          price: displayPrice,
          id: product.id, // ← Always use base product ID (NOT variant composite ID)
          // Metadata for cart-context to pass to server
          _variantLabel: variantLabel || undefined,
          _variantId: variantId || undefined,
        }
        : product;

      // addItem validates stock against the server and fires AddToCart analytics
      // (Meta/TikTok/GA/PostHog) ONLY on success — and shows the Arabic error toast
      // itself when blocked. Gate the success UI on the result.
      if (addPendingRef.current) return;
      addPendingRef.current = true;
      setIsAddingToCart(true);
      void (async () => {
        try {
          const ok = await addItem(productToAdd, quantity);
          if (!ok) return;
          trackProductChoice(recordedChoices.current, product.id, variantId, "variant_cart_confirmed");
          setIsAddedToCart(true);
          setTimeout(() => setIsAddedToCart(false), 2000);
        } finally {
          addPendingRef.current = false;
          setIsAddingToCart(false);
        }
      })();
    }
  };

  const handleQuantityChange = (delta: number) => {
    const newQuantity = quantity + delta;
    if (newQuantity >= 1 && newQuantity <= Math.max(1, displayStock)) {
      setQuantity(newQuantity);
    }
  };

  const handleShare = async () => {
    if (!product) return;

    const shareData = {
      title: product.name,
      text: hasPrice ? t("share.text", { name: product.name, price: formatIQD(displayPrice) }) : product.name,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        toast({
          title: t("toast.shared"),
          description: t("toast.sharedDetail"),
        });
      } else {
        // Fallback: copy to clipboard
        await navigator.clipboard.writeText(window.location.href);
        toast({
          title: t("toast.copied"),
          description: t("toast.copiedDetail"),
        });
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        toast({
          title: t("toast.error"),
          description: t("toast.shareError"),
          variant: "destructive",
        });
      }
    }
  };

  if (isLoading) {
    // The skeleton must be at least a viewport tall. It used to be a bare
    // 400px block, which laid the footer out at ~529px — above the fold — and
    // the real product content then shoved it down the page. That single jump
    // was the entire product-page CLS (0.42 measured on a throttled phone).
    // Reserving a viewport keeps the footer below the fold from the first
    // paint, so filling in the content shifts nothing the user can see.
    return (
      <div className="flex-1 flex flex-col bg-background">
        <main
          data-testid="pdp-loading-skeleton"
          className="flex-1 container mx-auto py-8 min-h-[calc(100vh-4rem)]"
        >
          <div className="grid gap-8 md:grid-cols-2">
            <Skeleton className="aspect-square w-full rounded-xl" />
            <div className="flex flex-col gap-4">
              <Skeleton className="h-9 w-3/4 rounded-lg" />
              <Skeleton className="h-6 w-1/3 rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="flex-1 flex flex-col bg-background">
        <main className="flex-1 container mx-auto py-8 text-center bg-destructive/5 rounded-lg p-8 m-8 border border-destructive/20">
          <h1 className="text-2xl font-bold mb-4">{t("notFound.title")}</h1>
          <p className="text-muted-foreground mb-4">{t("notFound.description")}</p>
          <Button onClick={() => setLocation("/products")}>{t("notFound.browse")}</Button>
        </main>
      </div>
    );
  }

  const chooseVariant = (variant: ProductVariant, resolved = false) => {
    setSelectedVariant(variant);
    trackProductChoice(recordedChoices.current, product.id, variant.id,
      resolved ? "variant_resolved" : "variant_select");
  };
  const noteVariantHandoff = () =>
    trackProductChoice(recordedChoices.current, product.id, selectedVariant?.id, "variant_whatsapp_click");

  // Calculate rating
  // Format the translated copy before inserting the URL. The RTL range formatter
  // must not insert bidi controls into numeric segments of a product slug or query.
  const productWhatsAppMessage = (key: "whatsapp.message" | "whatsapp.availabilityMessage") => {
    const urlToken = "{PRODUCT_PAGE_URL}";
    return t(key, { name: product.name, url: urlToken }).replace(urlToken, () => window.location.href);
  };

  const productRating = Number(product.rating || 0);
  const reviewCount = product.reviewCount || 0;
  const inStock = displayStock > 0;
  const isKilogramProduct = isSoldByKilogram(product);
  const productDisplay = getProductDisplayIdentity(product);
  const productMeta = buildProductSeoMeta(product, { locale });
  const decisionSpecs = (product.specifications ?? {}) as Record<string, unknown>;
  const displaySpecs = visibleProductSpecs(decisionSpecs, selectedVariant?.specifications, product.slug);
  const choiceFacts = productChoiceFacts(visibleProductSpecs(decisionSpecs, undefined, product.slug), selectedVariant ? visibleProductSpecs({}, selectedVariant.specifications, product.slug) : undefined, requiresVariantSelection);
  const decisionCardBenefit =
    typeof decisionSpecs.__cardBenefit === "string" ? decisionSpecs.__cardBenefit.trim() : "";
  const decisionBenefits = Array.isArray(decisionSpecs.benefits)
    ? decisionSpecs.benefits.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  const intro = productIntro(product.description, decisionCardBenefit);
  // When the short line was taken from the description itself, do not print it twice.
  const descriptionText = (product.description ?? '').trim();
  const descriptionBody = intro && descriptionText.startsWith(intro)
    ? descriptionText.slice(intro.length).trim()
    : descriptionText;
  const safetyWarnings = Array.isArray(displaySpecs.safetyWarnings)
    ? displaySpecs.safetyWarnings.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : typeof displaySpecs['تحذيرات'] === 'string' ? [displaySpecs['تحذيرات']] : [];

  return (
    <div className="flex-1 flex flex-col bg-background">
      <MetaTags
        title={productMeta.title}
        description={productMeta.description}
        image={product.image || product.thumbnail || 'https://www.aquavoiq.com/og-image.jpg'}
        type="product"
        price={priceDisplay.price ?? undefined}
      />

      <main id="main-content" className="flex-1 py-4 md:py-12" dir={dir}>
        <div className="container mx-auto px-4">
          <>
            {/* Breadcrumbs */}
            <Breadcrumb className="mb-3 md:mb-6">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href="/" className="inline-flex items-center">{t("breadcrumb.home")}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href="/products" className="inline-flex items-center">{t("breadcrumb.products")}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{localizeCategoryName(product.category, locale)}</BreadcrumbPage>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:inline-flex" />
                <BreadcrumbItem className="hidden md:inline-flex">
                  <BreadcrumbPage>{bidi(productDisplay.name)}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            {/* Product Header */}
            {product.explodedViewParts && product.explodedViewParts.length > 0 && (
              <div className="mb-12">
                <ExplodedProductView product={product} />
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2 lg:gap-12">
              {/* min-w-0: without it a long row of thumbnails makes the whole page wider than a phone screen. */}
              <div className="relative min-w-0">
                {/* Product Badges */}
                <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
                  {product.isNew && <Badge className="bg-blue-500 shadow-lg">{t("badges.new")}</Badge>}
                  {product.isBestSeller && <Badge className="bg-amber-500 shadow-lg">{t("badges.bestSeller")}</Badge>}
                  {product.ecoFriendly && (
                    <Badge variant="secondary" className="bg-green-100 text-green-700 gap-1 shadow-lg">
                      <Leaf className="w-3 h-3" aria-hidden="true" /> {t("badges.eco")}
                    </Badge>
                  )}
                </div>

                {product3DMeta ? (
                  <>
                    {/* 3D Viewer — يحمل المكتبة الثقيلة بعد طلب الزبون */}
                    <Product3DViewer
                      src={product3DMeta.src}
                      poster={product3DMeta.poster}
                      productName={product.name}
                      pieceCode={exactPieceCode}
                    />
                    {/* الصور الفوتوغرافية تحت كمرجع */}
                    <div className="mt-4">
                      <ProductImageGallery
                        images={
                          galleryImages
                        }
                        productName={product.name}
                      />
                    </div>
                  </>
                ) : (
                  <ProductImageGallery
                    images={
                      galleryImages
                    }
                    productName={product.name}
                    heroTransitionName={heroTransitionName}
                  />
                )}
              </div>

              {/* Product Info */}
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-2 mb-2">
                  {productDisplay.brand ? (
                    <span className="text-primary font-semibold text-sm uppercase tracking-[0.06em]">
                      <bdi dir="ltr">{productDisplay.brand}</bdi>
                    </span>
                  ) : null}
                </div>

                <h1 className="text-xl md:text-2xl font-bold mb-4">{bidi(productDisplay.name)}</h1>
                {intro && <p data-testid="product-intro" className="mb-6 text-base leading-8 text-muted-foreground">{bidi(intro)}</p>}

                {product3DMeta && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/10">
                      {t("badges.samePiece")}
                    </Badge>
                    <Badge variant="outline">
                      {t("badges.view3d")}
                    </Badge>
                    {exactPieceCode && (
                      <Badge variant="outline">
                        {exactPieceCode}
                      </Badge>
                    )}
                  </div>
                )}

                {/* Display Model */}
                {displayModel && (
                  <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground bg-secondary/20 p-2 rounded-md w-fit border border-border/50">
                    <span className="font-semibold text-xs px-2 py-1 bg-primary/10 text-primary rounded-md uppercase tracking-wider">{t("badges.model")}</span>
                    <span className="font-mono text-base font-medium">{displayModel}</span>
                  </div>
                )}

                {/* Rating — hide if no reviews */}
                {product.reviewCount > 0 && (
                <div className="flex items-center gap-2 mb-6">
                  <div className="flex text-amber-400" role="img" aria-label={t("rating.aria", { rating: product.rating })}>
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        aria-hidden="true"
                        className={`w-5 h-5 ${i < Math.floor(product.rating) ? "fill-current" : ""}`}
                      />
                    ))}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {t("rating.count", { rating: product.rating, count: product.reviewCount })}
                  </span>
                </div>
                )}

                <div className="mb-4">
                  {hasPrice ? (
                    <>
                      <div className="flex items-baseline gap-3 flex-wrap">
                        <span className="whitespace-nowrap text-4xl font-bold text-primary">
                          {requiresVariantSelection && <span className="me-2 align-middle text-xs font-semibold text-muted-foreground">{t("price.from")}</span>}
                          {formatPrice(displayPrice)}
                          {/* Unit of sale sits on the price itself. Sand and
                              stone are priced per kilo, and a shopper should
                              not have to find that out from the quantity row. */}
                          {isKilogramProduct && (
                            <span className="ms-1 text-base font-medium text-muted-foreground">{t("price.perKilo")}</span>
                          )}
                        </span>
                        {displayOriginalPrice !== null && (
                          <span className="whitespace-nowrap text-xl text-muted-foreground line-through decoration-destructive decoration-2">
                            {formatPrice(displayOriginalPrice)}
                          </span>
                        )}
                      </div>
                      {woodSaleActive ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Badge className="border border-[#173a43]/10 bg-[#173a43] px-3 py-1.5 text-white shadow-sm hover:bg-[#173a43]">
                            {t("sale.monthEnd")}
                          </Badge>
                          <WoodSaleCountdown />
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold text-muted-foreground">{t(hasEmbeddedVariants ? "price.pending" : "price.soon")}</span>
                    </div>
                  )}
                </div>

                {/* Stock Status */}
                <div className="flex items-center gap-2 mb-4" role="status">
                  {isComingSoon ? (
                    <span className="text-sm font-medium text-muted-foreground">{t("price.soon")}</span>
                  ) : requiresVariantSelection ? (
                    <span className="text-sm font-medium text-muted-foreground">{t("stock.chooseVariant")}</span>
                  ) : displayStock > 0 ? (
                    <>
                      <Check className="w-4 h-4 text-green-500" aria-hidden="true" />
                      <span className="text-sm font-medium text-green-600 dark:text-green-400">
                        {isKilogramProduct
                          ? t("volcanicSizes.inStockKg", { count: displayStock })
                          : t("stock.available", { count: displayStock })}
                      </span>
                    </>
                  ) : (
                    <>
                      <Package className="w-4 h-4 text-red-500" aria-hidden="true" />
                      <span className="text-sm font-medium text-red-600 dark:text-red-400">
                        {t("stock.unavailable")}
                      </span>
                    </>
                  )}
                </div>

                {/* Product Variants - Check for multi-dimensional first, then embedded */}
                {hasEmbeddedVariants && product.variants && (
                  <div className="aq-motion-options mb-6">
                    {/* Try MultiDimensionVariantSelector first (for color + size products) */}
                    <MultiDimensionVariantSelector
                      variants={activeVariants}
                      selectedVariantId={selectedVariant?.id || ""}
                      onVariantSelect={chooseVariant}
                      onResolvedVariantSelect={(variant) => chooseVariant(variant, true)}
                      comingSoon={isProductComingSoon(product)}
                    />
                    {/* Single-dimension products (for example: one fixed color + multiple sizes)
                        are handled here. The selector itself hides when the variant set truly has
                        multiple changing dimensions, so a constant color must not suppress sizes. */}
                    <EmbeddedVariantSelector
                      variants={activeVariants}
                      selectedVariantId={selectedVariant?.id || ""}
                      onVariantSelect={chooseVariant}
                      comingSoon={isProductComingSoon(product)}
                      productCategory={product.category}
                      productSlug={product.slug}
                      showSelectionDetails={false}
                    />
                  </div>
                )}

                {/* For existing lava stones, show the 4 real supplier sizes as
                    customer-facing choices without changing historical base-SKU
                    stock/return identities. Once true variants are enabled,
                    the embedded selector above takes over. */}
                {!hasEmbeddedVariants && <VolcanicSizeOptions product={product} />}

                {/* Product Variants - Legacy (separate products) */}
                {!hasEmbeddedVariants && legacyVariants && legacyVariants.length > 1 && (
                  <div className="mb-6">
                    <ProductVariantSelector
                      currentProduct={product}
                      variants={legacyVariants}
                    />
                  </div>
                )}

                {product.variants && product.variants.length > 0 && (
                  <Link href="/contact" className="mb-3 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4">{t("clarity.selectionHelp")}</Link>
                )}

                {/* Quantity & Add to Cart */}
                {hasPrice && displayStock > 0 && (
                  <div className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 md:block md:space-y-4">
                    <div className="flex items-center gap-4">
                      {/* On phones the stepper and the button share one row, so the label is for screen readers;
                          the per-kilo unit is already printed beside the price. */}
                      <span className="text-sm font-medium max-md:sr-only" id="quantity-label">{t("quantity.label")}{isKilogramProduct ? t("quantity.kilo") : ""}</span>
                      <div
                        className="flex items-center border rounded-lg"
                        role="group"
                        aria-labelledby="quantity-label"
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11 md:h-11 md:w-11 rounded-s-lg rounded-e-none"
                          onClick={() => handleQuantityChange(-1)}
                          disabled={quantity <= 1}
                          aria-label={t("quantity.decrease")}
                        >
                          <span aria-hidden="true">-</span>
                        </Button>
                        <span
                          className="w-12 text-center font-semibold"
                          aria-live="polite"
                          aria-atomic="true"
                        >
                          {quantity}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11 md:h-11 md:w-11 rounded-e-lg rounded-s-none"
                          onClick={() => handleQuantityChange(1)}
                          disabled={quantity >= displayStock}
                          aria-label={t("quantity.increase")}
                        >
                          <span aria-hidden="true">+</span>
                        </Button>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    {/*
                      One primary action above the fold. Wishlist, compare and
                      share used to sit beside it as three more filled buttons
                      and competed with it visually; they are now a quiet
                      text-and-icon row underneath (Baymard: secondary actions
                      belong in a lower visual tier, never level with add-to-cart).
                      min-w-0 stays load-bearing for long Sorani labels.
                    */}
                    <div className="contents md:flex md:flex-col md:gap-3">
                      <div ref={primaryAddRef} className="min-w-0">
                      <DynamicButton
                        // Keep the full-width conversion CTA on phones, while
                        // the original Dqnamo label/icon crossfade responds to
                        // the real add → adding → added request states.
                        width="full"
                        stateKey={isAddingToCart ? "adding" : isAddedToCart ? "added" : "ready"}
                        icon={isAddingToCart
                          ? <Loader2 className="animate-spin motion-reduce:animate-none" />
                          : isAddedToCart
                            ? <Check />
                            : <ShoppingCart />}
                        className={`h-12 w-full min-w-0 rounded-lg text-base font-semibold md:text-lg ${isAddedToCart ? "border-green-600 bg-green-600 hover:bg-green-700" : ""}`}
                        onClick={handleAddToCart}
                        disabled={isAddingToCart || !canPurchase}
                        aria-disabled={isAddingToCart || !canPurchase}
                        aria-busy={isAddingToCart}
                      >
                        {isAddingToCart ? t("cart.adding") : isAddedToCart ? t("cart.added") : requiresVariantSelection ? t("cart.chooseVariant") : t("cart.add")}
                      </DynamicButton>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center justify-between gap-1 text-sm">
                        <WishlistButton
                          product={product}
                          variant="default"
                          size="sm"
                          className="h-10 flex-1 min-w-0 gap-1.5 border-0 bg-transparent px-2 text-muted-foreground shadow-none hover:bg-muted hover:text-foreground"
                        />
                        <CompareButton
                          productId={product.id}
                          variant="full"
                          className="h-10 flex-1 min-w-0 border-0 bg-transparent px-2 text-muted-foreground shadow-none hover:bg-muted hover:text-foreground"
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-10 flex-1 min-w-0 gap-1.5 px-2 text-muted-foreground hover:text-foreground"
                          onClick={handleShare}
                          aria-label={t("share.label")}
                        >
                          <Share2 className="w-4 h-4" aria-hidden="true" />
                          {t("share.short")}
                        </Button>
                      </div>
                    </div>
                    {/* WhatsApp CTA — secondary; also carries the 24/7 support trust signal */}
                    <WhatsAppLink
                      source="product"
                      productId={product.id}
                      productName={product.name}
                      category={product.category}
                      message={productWhatsAppMessage("whatsapp.message")}
                      className="col-span-2 flex items-center justify-center gap-2 w-full h-11 rounded-md border border-green-600/30 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/20 text-sm font-medium transition-colors"
                      onClick={() => {
                        noteVariantHandoff();
                        void import("@/lib/analytics").then(m => m.trackWhatsAppClick("product", product.name));
                      }}
                    >
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.625.846 5.059 2.284 7.034L.789 23.492l4.624-1.467A11.96 11.96 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.75c-2.115 0-4.142-.57-5.913-1.652l-.424-.252-2.744.871.876-2.67-.276-.44A9.72 9.72 0 012.25 12 9.75 9.75 0 0112 2.25 9.75 9.75 0 0121.75 12 9.75 9.75 0 0112 21.75z"/></svg>
                      {t("whatsapp.support")}
                    </WhatsAppLink>
                  </div>
                )}

                {/* Out of Stock Button */}
                {!hasPrice && (
                  <Button size="lg" variant="outline" className="w-full gap-2 h-12 mb-6" disabled aria-disabled="true">
                    <Package className="w-5 h-5" aria-hidden="true" />
                    {t("price.soon")}
                  </Button>
                )}
                {hasPrice && displayStock <= 0 && (
                  <div className="mb-6 space-y-2">
                    <Button size="lg" variant="outline" className="w-full gap-2 h-12" disabled aria-disabled="true">
                      <Package className="w-5 h-5" aria-hidden="true" />
                      {isComingSoon ? t("price.soon") : t("stock.unavailable")}
                    </Button>
                    <WhatsAppLink
                      source="product"
                      productId={product.id}
                      productName={product.name}
                      category={product.category}
                      message={productWhatsAppMessage("whatsapp.availabilityMessage")}
                      onClick={noteVariantHandoff}
                      className="flex h-11 w-full items-center justify-center rounded-md border border-green-600/30 px-4 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-950/20"
                    >
                      {t("whatsapp.askAvailability")}
                    </WhatsAppLink>
                  </div>
                )}

                {/* حوض بقياس ثاني: يظهر حتى لو القياس المختار خالص، لأن هذا بالضبط وقت ما يحتاجه الزبون */}
                {isGlassTankProduct(product) && (
                  <CustomTankRequest productId={product.id} productName={product.name} category={product.category} />
                )}


                {/* Purchase confidence — real, verifiable facts only (Cash on
                    Delivery, flat shipping fee, 24/7 support), surfaced right
                    above the quantity/CTA controls. */}
                <ul
                  className="flex flex-col gap-2 mb-4 pt-5 border-t border-border list-none"
                  aria-label={t("trust.label")}
                >
                  <li className="flex items-center gap-2 text-sm">
                    <Truck className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span className="font-medium">{deliveryFeeForOrder(displayPrice * quantity, shippingFee) === 0 ? t("trust.deliveryFree") : t("trust.delivery", { fee: formatIQD(shippingFee) })}</span>
                  </li>
                  <li className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="w-4 h-4" aria-hidden="true" />
                    <span>{t("trust.deliveryTime", { days: DELIVERY_DAYS })}</span>
                  </li>
                  <li className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Banknote className="w-4 h-4" aria-hidden="true" />
                    <span>{t("trust.payment")}</span>
                  </li>
                  <li><Link href="/return-policy" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">{t("clarity.warrantyPolicy")}</Link></li>
                </ul>

                {/* The product text itself. It used to sit inside the closed "specifications"
                    section, so on a phone the shopper saw one line and a price. */}
                {descriptionBody && (
                  <div data-testid="product-description" className="mb-6 whitespace-pre-line border-t border-border pt-5 text-base leading-8 text-foreground">
                    {bidi(descriptionBody)}
                  </div>
                )}

                <ProductChoiceSummary facts={choiceFacts} variantLabel={selectedVariant?.label} />
                <ProductChoiceSummary facts={choiceFacts} dimensions variantLabel={selectedVariant?.label} />
                {product.slug === 'yee-3006' && <p className="mb-4 border-s-2 border-primary ps-4 text-sm leading-7 text-muted-foreground">{t('clarity.heater')}</p>}

                <FoodProductFacts product={product} />
                {safetyWarnings.length > 0 && <aside className="mb-5 text-sm leading-7 text-muted-foreground" aria-label={t('clarity.beforeUse')}>
                  <p><span className="font-semibold text-foreground">{t('clarity.beforeUse')}: </span>{bidi(safetyWarnings[0])}</p>
                  {safetyWarnings.length > 1 && <a href="#product-info-usage" className="underline underline-offset-4" onClick={() => document.getElementById('product-info-usage')?.querySelector<HTMLButtonElement>('button[data-state="closed"]')?.click()}>{t('usage.safety')}</a>}
                </aside>}

                {product3DMeta && (
                  <ul className="mb-6 grid gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm list-none">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{t("model3d.note1")}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{t("model3d.note2")}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{t("model3d.note3")}</span>
                    </li>
                  </ul>
                )}

                {/* YEE Certificate of Authenticity - Trust Signal */}
                {product?.brand?.toLowerCase() === 'yee' && (
                  <Link href="/verify-certificate/yee" className="flex items-center gap-3 py-3 text-muted-foreground hover:text-foreground mt-2 cursor-pointer">
                    <div className="w-10 h-10 rounded-full bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-5 h-5 text-yellow-600" aria-hidden="true" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-yellow-800 dark:text-yellow-300 flex items-center gap-1">
                        {t("certificate.title")}
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </p>
                      <p className="text-xs text-yellow-600/80 dark:text-yellow-400/60">{t("certificate.detail")}</p>
                    </div>
                    <Shield className="w-5 h-5 text-yellow-500 flex-shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>

            <div className="mt-8 mb-12 space-y-0 border-t border-border" key={product.id}>
              <nav aria-label={t("information.navigation")} className="hidden flex-wrap gap-2 md:flex">
                {[
                  ["benefits", t("tabs.benefits")], ["specs", t("tabs.specs")],
                  ["usage", t("tabs.usage")], ["shipping", t("tabs.shipping")],
                  ["reviews", t("tabs.reviews", { count: product.reviewCount ?? 0 })],
                ].map(([id, label]) => (
                  <a key={id} href={`#product-info-${id}`} className="rounded-full border border-border px-4 py-2 text-sm hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a>
                ))}
              </nav>
              <ProductInformationSection defaultOpen={decisionBenefits.length > 0} id="product-info-benefits" title={t("benefits.title")} icon={<Leaf className="h-5 w-5 text-primary" aria-hidden="true" />}>
                <div className="space-y-4" dir={dir}>
                  {decisionBenefits.length > 0 ? (
                    <ul className={decisionBenefits.length > 2 ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : decisionBenefits.length === 2 ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
                      {decisionBenefits.map((benefit, index) => (
                        <li key={`${index}-${benefit}`} className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm leading-7 md:p-4">
                          <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          <span>{bidi(benefit)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm leading-7 text-muted-foreground">{t("benefits.infoBeforeDetail")}</p>
                  )}
                </div>
              </ProductInformationSection>
              <ProductInformationSection id="product-info-specs" title={t("specs.title")} icon={<Info className="h-5 w-5 text-primary" aria-hidden="true" />}>
                <div className="space-y-4" dir={dir}>
                  <h3 className="font-semibold">{t("specs.info")}</h3>
                  <dl className={product.reviewCount > 0 ? "grid gap-4 sm:grid-cols-3" : "grid gap-4 sm:grid-cols-2"}>
                    <div className="space-y-1 rounded-lg bg-muted/50 p-4">
                      <dt className="text-sm text-muted-foreground">{t("specs.brand")}</dt>
                      <dd className="font-medium">{product.brand}</dd>
                    </div>
                    <div className="space-y-1 rounded-lg bg-muted/50 p-4">
                      <dt className="text-sm text-muted-foreground">{t("specs.category")}</dt>
                      <dd className="font-medium">{localizeCategoryName(product.category, locale)}</dd>
                    </div>
                    {product.reviewCount > 0 && (
                      <div className="space-y-1 rounded-lg bg-muted/50 p-4">
                        <dt className="text-sm text-muted-foreground">{t("specs.rating")}</dt>
                        <dd className="font-medium">{product.rating}/5</dd>
                      </div>
                    )}
                  </dl>

                    {/* Custom Specifications Table */}
                    {product.specifications && Object.keys(product.specifications).length > 0 && (
                      <div className="mt-6">
                        <ProductSpecificationsTable
                          specifications={displaySpecs}
                          category={product.category}
                        />
                      </div>
                    )}
                </div>
              </ProductInformationSection>
              <ProductInformationSection id="product-info-usage" title={t("usage.title")} icon={<Shield className="h-5 w-5 text-primary" aria-hidden="true" />}>
                <div className="grid gap-6 md:grid-cols-2" dir={dir}>
                    <div>
                      <h3 className="font-semibold mb-2 text-start">{t("usage.howTo")}</h3>
                      {Array.isArray(product.specifications?.usageInstructions) && product.specifications.usageInstructions.length > 0 ? (
                        <ul className="list-decimal list-inside space-y-1 text-muted-foreground text-start">
                          {product.specifications.usageInstructions.map((step: string, idx: number) => (
                            <li key={idx}>{bidi(step)}</li>
                          ))}
                        </ul>
                      ) : product.specifications?.["طريقة الاستخدام"] ? (
                        <p className="text-muted-foreground text-sm leading-relaxed text-start" style={{ whiteSpace: 'pre-line' }}>
                          {bidi(String(product.specifications["طريقة الاستخدام"]))}
                        </p>
                      ) : (
                        <ul className="list-decimal list-inside space-y-1 text-muted-foreground text-start">
                          <li>{t("usage.default1")}</li>
                          <li>{t("usage.default2")}</li>
                          <li>{t("usage.default3")}</li>
                          <li>{t("usage.default4")}</li>
                        </ul>
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2 text-start">{t("usage.safety")}</h3>
                      {Array.isArray(product.specifications?.safetyWarnings) && product.specifications.safetyWarnings.length > 0 ? (
                        <ul className="list-disc list-inside space-y-1 text-muted-foreground text-start">
                          {product.specifications.safetyWarnings.map((warning: string, idx: number) => (
                            <li key={idx}>{bidi(warning)}</li>
                          ))}
                        </ul>
                      ) : product.specifications?.["تحذيرات"] ? (
                        <p className="text-muted-foreground text-sm leading-relaxed text-start" style={{ whiteSpace: 'pre-line' }}>
                          {bidi(String(product.specifications["تحذيرات"]))}
                        </p>
                      ) : (
                        <ul className="list-disc list-inside space-y-1 text-muted-foreground text-start">
                          <li>{t("usage.safety1")}</li>
                          <li>{t("usage.safety2")}</li>
                          <li>{t("usage.safety3")}</li>
                          <li>{t("usage.safety4")}</li>
                        </ul>
                      )}
                    </div>
                </div>
              </ProductInformationSection>
              <ProductInformationSection id="product-info-shipping" title={t("shipping.title")} icon={<Truck className="h-5 w-5 text-primary" aria-hidden="true" />}>
                <div className="grid gap-6 md:grid-cols-2" dir={dir}>
                    <div>
                      <h3 className="font-semibold mb-2 text-start">{t("shipping.policyTitle")}</h3>
                      <ul className="list-disc space-y-1 text-muted-foreground text-start ps-5">
                        <li>{t("shipping.flat", { fee: formatIQD(shippingFee), limit: formatIQD(FREE_DELIVERY_OVER_IQD) })}</li>
                        <li>{t("shipping.time", { days: DELIVERY_DAYS })}</li>
                      </ul>
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2 text-start">{t("shipping.exchangeTitle")}</h3>
                      <ul className="list-disc space-y-1 text-muted-foreground text-start ps-5">
                        <li>{t("shipping.exchange1")}</li>
                        <li>{t("shipping.exchange2")}</li>
                        <li>{t("shipping.exchange3")}</li>
                        <li>{t("shipping.exchange4")}</li>
                      </ul>
                    </div>
                </div>
              </ProductInformationSection>
              <ProductInformationSection id="product-info-reviews" title={t("reviews.title")} icon={<Star className="h-5 w-5 text-primary" aria-hidden="true" />}>
                <div className="space-y-4" dir={dir}>


                    {/* Customer reviews from the existing API */}
                    <div className="space-y-4">
                      <ProductReviews
                        productId={product.id}
                        productName={product.name}
                      />
                    </div>

                    <Alert className="bg-blue-50 border-blue-200">
                      <Info className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      <AlertDescription className="text-sm text-blue-900">
                        {t("reviews.cta")}
                      </AlertDescription>
                    </Alert>
                </div>
              </ProductInformationSection>
            </div>

            {/* Frequently Bought Together (Real Data) */}
            <RecommendationsSection
              currentProduct={product}
              productId={product.id}
              type="frequently-bought-together"
              title={t("related.fbt")}
            />


            {/* Similar Products (Real Data) */}
            {/* No third "trending" rail here. Three stacked recommendation
                rails pushed the mobile page past 11,000px, and a store-wide
                bestseller list with a pulsing "live" badge is not relevant to
                the product being viewed; the home page already has it. */}
            <RecommendationsSection
              currentProduct={product}
              productId={product.id}
              type="similar"
              title={t("related.similar")}
            />

            {/* The guides for this product's category. Same shared map the
                crawler-visible markup uses, so a reader and Googlebot are
                offered the same onward reading. */}
            <GuideLinksSection category={product.category} />
          </>
        </div>
      </main>

      {/* On phones the sticky purchase bar is there; a second floating button only covers the text. */}
      <BackToTop className="hidden md:inline-flex" />

      {/* P1.8: Sticky mobile Add to Cart bar */}
      {product && canPurchase && isPrimaryAddPastViewport && !isEditingText && (
        <div className="aq-sticky-purchase fixed bottom-0 left-0 right-0 z-40 md:hidden bg-background/95 backdrop-blur border-t border-border p-3 flex items-center gap-3 safe-bottom">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-primary truncate">
              {formatPrice(displayPrice)}
              {isKilogramProduct && <span className="text-xs font-medium text-muted-foreground">{t("price.perKilo")}</span>}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {selectedVariant?.label
                ? t("cart.stickyVariantQty", { variant: selectedVariant.label, quantity })
                : t("cart.stickyQty", { quantity })}
            </p>
          </div>
          <Button
            size="sm"
            className={`gap-2 h-10 px-5 font-bold shrink-0 ${isAddedToCart ? "bg-green-500 hover:bg-green-600" : ""}`}
            onClick={handleAddToCart}
            disabled={isAddingToCart}
            aria-busy={isAddingToCart}
          >
            {isAddingToCart ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                {t("cart.adding")}
              </>
            ) : isAddedToCart ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                {t("cart.added")}
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                {t("cart.addShort")}
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

// --- New Recommendations Component ---

function RecommendationsSection({ currentProduct, productId, type, title }: { currentProduct: Product; productId: string, type: 'frequently-bought-together' | 'similar', title: string }) {
  const { locale } = useLocale();
  const { data: products, isLoading } = useQuery({
    queryKey: ['recommendations', type, productId, locale],
    queryFn: () =>
      type === 'frequently-bought-together'
        ? fetchFrequentlyBoughtTogether(productId)
        : fetchSimilarProducts(productId),
    enabled: !!productId
  });

  if (isLoading) return <div className="mt-16"><Skeleton className="h-64 w-full" /></div>;
  const food = getFoodProfile(currentProduct);
  const relevantProducts = (products ?? []).filter(candidate => {
    if (candidate.id === currentProduct.id) return false;
    if (!food || food.accessory) return true;
    if (type === "similar") return areFoodAlternatives(currentProduct, candidate);
    const candidateFood = getFoodProfile(candidate);
    return !candidateFood || candidateFood.accessory || areFoodAlternatives(currentProduct, candidate);
  });
  if (relevantProducts.length === 0) return null;
  const foodComparison = food && !food.accessory && type === "similar" ? foodComparisonCopy(locale) : null;

  return (
    <div className="mt-16">
      <h2 className="text-2xl sm:text-3xl font-bold mb-3">{foodComparison?.title ?? title}</h2>
      {foodComparison && <p className="mb-5 text-sm leading-6 text-muted-foreground">{foodComparison.note}</p>}
      {/* Two columns on phones, same as the products grid: four full-width
          cards per rail is what made the page so long to scroll. Capped at 4. */}
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
        {relevantProducts.slice(0, 4).map((product: Product) => (
          <div key={product.id} className="h-full">
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </div>
  );
}
