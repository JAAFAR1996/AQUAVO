import { Switch, Route, Redirect, useLocation } from "wouter";
import { lazy, Suspense, useEffect, useState, useRef, useCallback, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { lazyWithTranslations } from "@/i18n/lazy-with-translations";
import { PageLoader, AppInitLoader } from "@/components/ui/loaders";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CartProvider } from "@/contexts/cart-context";
import { WishlistProvider } from "@/contexts/wishlist-context";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { ShippingFeeProvider } from "@/contexts/shipping-fee-context";
import { RequireAdmin } from "@/components/auth/require-admin";
import { FlowGateProvider } from "@/lib/motion/flow-gate-context";
// Lazy-load heavy effects that read DOM geometry and cause forced reflows
const ScrollProgress = lazy(() => import("@/components/effects/scroll-progress").then(m => ({ default: m.ScrollProgress })));
const FloatingActionButton = lazy(() => import("@/components/effects/floating-action-button").then(m => ({ default: m.FloatingActionButton })));
const Analytics = lazy(() => import("@vercel/analytics/react").then(m => ({ default: m.Analytics })));
const SpeedInsights = lazy(() => import("@vercel/speed-insights/react").then(m => ({ default: m.SpeedInsights })));

import { initGA, trackPageView } from "@/lib/analytics";
import { getClientSessionId } from "@/lib/client-session";
import { startVisiblePresence } from "@/lib/visible-presence";
import { captureAttributionFromUrl } from "@/lib/attribution";
import { initPostHog, phTrackPageView } from "@/lib/posthog";
import { useMetaPixelInit, useMetaPageView } from "@/hooks/use-meta-pixel";
import { useDeviceDetection } from "@/hooks/use-device-detection";

import { ComparisonProvider } from "@/contexts/comparison-context";
import { NavbarPreferencesProvider } from "@/hooks/use-navbar-preferences";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { LocaleProvider } from "@/i18n/locale-context";
import { SkipToMainLink } from "@/components/ui/skip-to-main";
const GuideRelatedProducts = lazy(() => import("@/components/seo/guide-related-products").then(m => ({ default: m.GuideRelatedProducts })));
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { PageTransition } from "@/components/ui/page-transition";
import { ListingNavigationBoundary, NavigationScrollReset } from "@/components/listing-navigation";

// Persistent chrome — rendered once in the shell around the Router
import Navbar from "@/components/navbar";
import { ShrimpLauncher } from "@/components/chat/shrimp-launcher";
import Footer from "@/components/footer";
import { layoutGroup } from "@/lib/layout-group";

// Direct imports for critical pages only (needed for fast first paint)
import Home from "@/pages/home";
const Products = lazy(() => import("@/pages/products"));
const Deals = lazy(() => import("@/pages/deals"));
const Bundles = lazy(() => import("@/pages/bundles"));

// Lazy load ALL non-critical pages for better performance (code splitting)
const NotFound = lazy(() => import("@/pages/404"));
const Journey = lazyWithTranslations(["tools"], () => import("@/pages/journey"));
const JourneyPlanner = lazyWithTranslations(["tools"], () => import("@/pages/journey-planner"));
const AdminDashboard = lazy(() => import("@/pages/admin-dashboard"));
const WinterSnow = lazy(() => import("@/components/seasonal/winter-snow"));
const FishBreedingCalculator = lazyWithTranslations(["tools"], () => import("@/pages/fish-breeding-calculator"));
const FishEncyclopedia = lazyWithTranslations(["tools"], () => import("@/pages/fish-encyclopedia"));
const FishFinder = lazyWithTranslations(["tools"], () => import("@/pages/fish-finder"));
const CommunityGallery = lazyWithTranslations(["tools"], () => import("@/pages/community-gallery"));
const ProductDetails = lazy(() => import("@/pages/product-details"));
const AiDriftwoodExperiment = lazyWithTranslations(["tools"], () => import("@/pages/ai-driftwood-experiment"));
const Profile = lazy(() => import("@/pages/profile"));
const FAQ = lazy(() => import("@/pages/faq"));
const Calculators = lazyWithTranslations(["tools"], () => import("@/pages/calculators"));
const FishHealthDiagnosis = lazyWithTranslations(["tools"], () => import("@/pages/fish-health-diagnosis"));
const Blog = lazy(() => import("@/pages/blog"));
const BlogPost = lazy(() => import("@/pages/blog-post"));
const OrderConfirmation = lazy(() => import("@/pages/order-confirmation"));
const CheckoutPage = lazy(() => import("@/pages/checkout"));
const Register = lazy(() => import("@/pages/register"));
const Compare = lazyWithTranslations(["tools"], () => import("@/pages/compare"));
const AquariumWizard = lazy(() => import("@/pages/aquarium-wizard"));
const FishCompatibility = lazyWithTranslations(["tools"], () => import("@/pages/fish-compatibility"));
const MergeProductsPage = lazy(() => import("@/pages/admin/merge-products"));
const AdminAI = lazy(() => import("@/pages/admin/admin-ai"));
const InvestPage = lazy(() => import("@/pages/invest"));
const PartnersPage = lazy(() => import("@/pages/partners"));
const AdminPartnersPage = lazy(() => import("@/pages/admin/partners"));
const AITools = lazyWithTranslations(["tools"], () => import("@/pages/ai-tools"));
const BeginnerGuide = lazyWithTranslations(["guides"], () => import("@/pages/beginner-guide"));
const FinancePage = lazy(() => import("@/pages/admin/finance"));
const FinanceHtmlReportPage = lazy(() => import("@/pages/admin/finance-report"));
const Wishlist = lazy(() => import("@/pages/wishlist"));
const SearchResults = lazyWithTranslations(["tools"], () => import("@/pages/search-results"));
const Sustainability = lazy(() => import("@/pages/sustainability"));
const GuidesIndex = lazyWithTranslations(["guides"], () => import("@/pages/guides-index"));
const EcoFriendlyGuide = lazyWithTranslations(["guides"], () => import("@/pages/guides-eco-friendly"));
const Guide5Mistakes = lazyWithTranslations(["guides"], () => import("@/pages/guides-5-mistakes"));
const GuideFishHiding = lazyWithTranslations(["guides"], () => import("@/pages/guides-fish-hiding"));
const GuideWaterMyths = lazyWithTranslations(["guides"], () => import("@/pages/guides-water-myths"));
const GuideEssentialTools = lazyWithTranslations(["guides"], () => import("@/pages/guides-essential-tools"));
const GuideWaterChangeSchedule = lazyWithTranslations(["guides"], () => import("@/pages/guides-water-change-schedule"));
const GuideTankRescuePlan = lazyWithTranslations(["guides"], () => import("@/pages/guides-tank-rescue-plan"));
const GuideFeedingTable = lazyWithTranslations(["guides"], () => import("@/pages/guides-feeding-table"));
const GuideFilterChoice = lazyWithTranslations(["guides"], () => import("@/pages/guides-filter-choice"));
const GuideTemperatureGuide = lazyWithTranslations(["guides"], () => import("@/pages/guides-temperature-guide"));
const GuideHappyFishSigns = lazyWithTranslations(["guides"], () => import("@/pages/guides-happy-fish-signs"));
const GuideAquariumSalt = lazyWithTranslations(["guides"], () => import("@/pages/guides-aquarium-salt"));
const GuideFilterMedia = lazyWithTranslations(["guides"], () => import("@/pages/guides-filter-media"));
const GuideAlgaeControl = lazyWithTranslations(["guides"], () => import("@/pages/guides-algae-control"));
const GuideWhiteScale = lazyWithTranslations(["guides"], () => import("@/pages/guides-white-scale"));
const GuideQuarantine = lazyWithTranslations(["guides"], () => import("@/pages/guides-quarantine"));
const GuideHeaterChoice = lazyWithTranslations(["guides"], () => import("@/pages/guides-heater-choice"));
const GuideTreatmentBasics = lazyWithTranslations(["guides"], () => import("@/pages/guides-treatment-basics"));
const GuideNewAquariumSetup = lazyWithTranslations(["guides"], () => import("@/pages/guides-new-aquarium-setup"));
const GuideWaterTestGuide = lazyWithTranslations(["guides"], () => import("@/pages/guides-water-test-guide"));
const GuideDecorStones = lazyWithTranslations(["guides"], () => import("@/pages/guides-decor-stones"));
const About = lazy(() => import("@/pages/about"));
const WhyAquavo = lazy(() => import("@/pages/why-aquavo"));
const ReturnPolicy = lazy(() => import("@/pages/return-policy"));
const PrivacyPolicy = lazy(() => import("@/pages/privacy-policy"));
const AlexaPrivacy = lazy(() => import("@/pages/alexa-privacy"));
const Terms = lazy(() => import("@/pages/terms"));
const VerifyCertificate = lazy(() => import("@/pages/verify-certificate"));
const OrderTracking = lazy(() => import("@/pages/order-tracking"));
const AdminLogin = lazy(() => import("@/pages/admin-login"));
const Shipping = lazy(() => import("@/pages/shipping"));
const Login = lazy(() => import("@/pages/login"));
const ForgotPassword = lazy(() => import("@/pages/forgot-password"));
const FishPatientsPage = lazyWithTranslations(["tools"], () => import("@/pages/fish-patients"));
const CulturalTwin = lazyWithTranslations(["tools"], () => import("@/pages/cultural-twin"));
const LinksPage = lazy(() => import("@/pages/links"));
const DesignsPage = lazy(() => import("@/pages/designs"));
const TemperatureGuide = lazyWithTranslations(["guides"], () => import("@/pages/temperature-guide"));
const InvoiceView = lazy(() => import("@/pages/invoice-view"));
const Contact = lazy(() => import("@/pages/contact"));

// Lazy load heavy global components
const AIChatBot = lazyWithTranslations(["tools"], () => import("@/components/chat/ai-chat-bot").then(m => ({ default: m.AIChatBot })));
const OnboardingTour = lazy(() => import("@/components/onboarding-tour").then(m => ({ default: m.OnboardingTour })));
const InstallPrompt = lazy(() => import("@/components/pwa/pwa-components").then(m => ({ default: m.InstallPrompt })));
const BirthdayCelebration = lazyWithTranslations(["tools"], () => import("@/components/birthday/birthday-celebration").then(m => ({ default: m.BirthdayCelebration })));
const OfflineIndicator = lazy(() => import("@/components/pwa/pwa-components").then(m => ({ default: m.OfflineIndicator })));
const UpdateBanner = lazy(() => import("@/components/pwa/pwa-components").then(m => ({ default: m.UpdateBanner })));

// Check the cheap eligibility condition before rendering the lazy component.
// Guests cannot receive a birthday coupon and need neither this component nor
// the tools dictionary. Signing in still mounts the complete celebration.
function AuthenticatedBirthdayCelebration() {
  const { user } = useAuth();
  return user ? <BirthdayCelebration /> : null;
}

// Deferred OnboardingTour: checks localStorage BEFORE importing heavy Joyride library.
// Returns null immediately for returning users (zero JS cost).
// For new users, defers import to requestIdleCallback (after paint).
function DeferredOnboardingTour() {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [location] = useLocation();

  useEffect(() => {
    const path = location;
    const isTargetPage = [
      '/fish-health-diagnosis',
      '/calculators',
      '/community-gallery'
    ].includes(path);

    if (!isTargetPage) {
      setShouldLoad(false);
      return;
    }

    const pageName = path.split('/')[1];
    const seenKey = `aquavo_tour_seen_${pageName}`;
    const globalDismissed = localStorage.getItem('aquavo_tours_dismissed');
    const pageSeen = localStorage.getItem(seenKey);

    if (globalDismissed || pageSeen) {
      setShouldLoad(false);
      return;
    }

    // Load after 1.5 seconds to ensure page layout is fully rendered
    const timer = window.setTimeout(() => {
      setShouldLoad(true);
    }, 1500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [location]);

  if (!shouldLoad) return null;
  return <OnboardingTour />;
}

function IdleMount({ children, timeout = 5000, requested = false, fallback = null }: { children: ReactNode; timeout?: number; requested?: boolean; fallback?: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const mount = () => setMounted(true);
    let idleId: number | undefined;
    const timer = window.setTimeout(() => {
      idleId = (window as any).requestIdleCallback?.(mount, { timeout: 2000 });
      if (!idleId) mount();
    }, timeout);

    return () => {
      window.clearTimeout(timer);
      if (idleId) (window as any).cancelIdleCallback(idleId);
    };
  }, [timeout]);

  if (!requested && !mounted) return <>{fallback}</>;
  return <>{children}</>;
}

function DeferredSentryInit() {
  useEffect(() => {
    const load = () =>
      import("@/lib/sentry").then(({ initSentry }) => initSentry());
    let idleId: number | undefined;
    const timer = window.setTimeout(() => {
      idleId = (window as any).requestIdleCallback?.(load, { timeout: 2000 });
      if (!idleId) void load();
    }, 7000);

    return () => {
      window.clearTimeout(timer);
      if (idleId) (window as any).cancelIdleCallback(idleId);
    };
  }, []);

  return null;
}

function isHostedAnalyticsOrigin() {
  if (typeof window === "undefined") return false;
  const hostname = window.location.hostname.toLowerCase();
  return (
    hostname === "www.aquavoiq.com" ||
    hostname === "aquavoiq.com" ||
    hostname.endsWith(".vercel.app")
  );
}

function DeferredThirdPartyAnalytics() {
  useEffect(() => {
    if (!isHostedAnalyticsOrigin()) return;

    const load = () => {
      void import("@/lib/third-party-analytics").then(({ loadThirdPartyAnalytics }) => {
        loadThirdPartyAnalytics();
      });
    };

    let idleId: number | undefined;
    const timer = window.setTimeout(() => {
      idleId = (window as any).requestIdleCallback?.(load, { timeout: 2500 });
      if (!idleId) load();
    }, 8000);

    return () => {
      window.clearTimeout(timer);
      if (idleId) (window as any).cancelIdleCallback(idleId);
    };
  }, []);

  return null;
}


// PageLoader and AppInitLoader are imported from @/components/ui/loaders

function Router() {
  return (
    <Switch>
      <Route path="/">{() => <PageTransition><Home /></PageTransition>}</Route>
      <Route path="/ar">{() => <PageTransition><Home /></PageTransition>}</Route>
      <Route path="/products">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <ListingNavigationBoundary><PageTransition><Products /></PageTransition></ListingNavigationBoundary>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/deals">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Deals /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/bundles">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Bundles /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Aquarium Setup Wizard */}
      <Route path="/aquarium-wizard">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><AquariumWizard /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/tank-builder">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><AquariumWizard /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>


      <Route path="/experiments/ai-natural-matte-driftwood">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><AiDriftwoodExperiment /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>


      {/* Lazy loaded product details */}
      <Route path="/products/:slug">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><ProductDetails /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuidesIndex /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/eco-friendly">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><EcoFriendlyGuide /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/5-mistakes">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Guide5Mistakes /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/fish-hiding">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideFishHiding /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/water-myths">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideWaterMyths /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/essential-tools">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideEssentialTools /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/water-change-schedule">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideWaterChangeSchedule /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/tank-rescue-plan">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideTankRescuePlan /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/feeding-table">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideFeedingTable /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/filter-choice">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideFilterChoice /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/temperature-guide">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideTemperatureGuide /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/happy-fish-signs">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideHappyFishSigns /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/aquarium-salt">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideAquariumSalt /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/filter-media">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideFilterMedia /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/algae-control">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideAlgaeControl /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/white-scale">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideWhiteScale /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/quarantine">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideQuarantine /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/heater-choice">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideHeaterChoice /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/treatment-basics">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideTreatmentBasics /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* New SEO/AEO Guide Pages — 2026 */}
      <Route path="/guides/new-aquarium-setup-iraq">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideNewAquariumSetup /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/aquarium-water-test-guide">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideWaterTestGuide /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/guides/aquarium-decor-stones-guide">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><GuideDecorStones /><GuideRelatedProducts /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Beginner Guide */}
      <Route path="/beginner-guide">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><BeginnerGuide /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded calculators */}
      <Route path="/calculators">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Calculators /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded routes */}
      <Route path="/journey/full">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Journey /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>
      <Route path="/journey">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><JourneyPlanner /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* AI Tools - Visual Analyzer */}
      <Route path="/ai-tools">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><AITools /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>





      {/* Lazy loaded fish encyclopedia */}
      <Route path="/fish-encyclopedia">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishEncyclopedia /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/fish-finder">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishFinder /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Fish Compatibility Calculator */}
      <Route path="/fish-compatibility">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishCompatibility /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>
      {/* Alias for /encyclopedia */}
      <Route path="/encyclopedia">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishEncyclopedia /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/wishlist">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><Wishlist /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/search">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><ListingNavigationBoundary><PageTransition><SearchResults /></PageTransition></ListingNavigationBoundary></Suspense></ErrorBoundary>)}
      </Route>

      {/* Lazy loaded compare page */}
      <Route path="/compare">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Compare /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded community gallery */}
      <Route path="/community-gallery">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><CommunityGallery /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded fish health diagnosis */}
      <Route path="/fish-health-diagnosis">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishHealthDiagnosis /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>
      <Route path="/fish-health">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishHealthDiagnosis /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Fish Patient Records */}
      <Route path="/fish-patients">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishPatientsPage /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Cultural Twin — التوأم الثقافي */}
      <Route path="/cultural-twin">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><CulturalTwin /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded fish breeding calculator */}
      <Route path="/fish-breeding-calculator">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FishBreedingCalculator /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/sustainability">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><Sustainability /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/about">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><About /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/about-aquavo">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><About /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/why-aquavo">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><WhyAquavo /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/return-policy">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><ReturnPolicy /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/privacy-policy">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><PrivacyPolicy /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/alexa-privacy">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><AlexaPrivacy /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/terms">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><Terms /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/verify-certificate/:id">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><VerifyCertificate /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>



      {/* Contact page */}
      <Route path="/contact">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Contact /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded FAQ */}
      <Route path="/faq">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><FAQ /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/order-confirmation/:id">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><OrderConfirmation /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/order-tracking">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><OrderTracking /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>

      {/* Tracking link from WhatsApp messages: opens the order without typing */}
      <Route path="/order-tracking/:orderNumber">
        {(params) => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><OrderTracking key={params.orderNumber} initialOrderNumber={params.orderNumber} /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>

      {/* Lazy loaded blog */}
      <Route path="/blog">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Blog /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Blog Post Detail */}
      <Route path="/blog/:id">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><BlogPost /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Field Sales Partners Program — public application */}
      <Route path="/partners">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><PartnersPage /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Invest Page */}
      <Route path="/invest">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><InvestPage /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Redirects for common 404s */}
      <Route path="/cart">{() => <Redirect to="/?open-cart=1" />}</Route>
      <Route path="/admin-login">{() => <Redirect to="/admin/login" />}</Route>
      <Route path="/returns">{() => <Redirect to="/return-policy" />}</Route>
      <Route path="/fish-doctor">{() => <Redirect to="/fish-health-diagnosis" />}</Route>
      <Route path="/auth">{() => <Redirect to="/login" />}</Route>

      <Route path="/shipping">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><PageTransition><Shipping /></PageTransition></Suspense></ErrorBoundary>)}
      </Route>
      <Route path="/login">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><Login /></Suspense></ErrorBoundary>)}
      </Route>

      {/* Lazy loaded register */}
      <Route path="/register">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Register />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded profile */}
      <Route path="/profile">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <PageTransition><Profile /></PageTransition>
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route path="/forgot-password">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><ForgotPassword /></Suspense></ErrorBoundary>)}
      </Route>

      <Route path="/admin/login">
        {() => (<ErrorBoundary><Suspense fallback={<PageLoader />}><AdminLogin /></Suspense></ErrorBoundary>)}
      </Route>

      {/* Admin: Finance HTML Management Report */}
      <Route path="/admin/finance/report">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <FinanceHtmlReportPage />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Admin: Finance Center */}
      <Route path="/admin/finance">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <FinancePage />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Admin: Field Sales Partners */}
      <Route path="/admin/partners">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <AdminPartnersPage />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Lazy loaded admin dashboard */}
      <Route path="/admin">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <AdminDashboard />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Admin: Merge Products */}
      <Route path="/admin/merge-products">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <MergeProductsPage />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Alias for merge-product (singular) */}
      <Route path="/admin/merge-product">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <MergeProductsPage />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Admin: AI Dashboard */}
      <Route path="/admin/ai">
        {() => (
          <ErrorBoundary>
            <RequireAdmin>
              <Suspense fallback={<PageLoader />}>
                <AdminAI />
              </Suspense>
            </RequireAdmin>
          </ErrorBoundary>
        )}
      </Route>

      {/* Checkout Page - Full page checkout (replaces dialog on mobile) */}
      <Route path="/checkout">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <CheckoutPage />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Layout picker sent to customers by link; kept out of menus and search */}
      <Route path="/designs">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <DesignsPage />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Links Page - QR Code Landing - No navbar/footer */}
      <Route path="/links">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <LinksPage />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Temperature Guide — Story 4 Lead Magnet (standalone, no navbar) */}
      <Route path="/temperature-guide">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <TemperatureGuide />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      {/* Manual Invoice View (Standalone) */}
      <Route path="/invoice/:token">
        {() => (
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <InvoiceView />
            </Suspense>
          </ErrorBoundary>
        )}
      </Route>

      <Route>
        {() => (<Suspense fallback={<PageLoader />}><NotFound /></Suspense>)}
      </Route>
    </Switch>
  );
}

function AppShell() {
  // Initialize device detection (adds body classes automatically)
  useDeviceDetection();
  const [location] = useLocation();
  const group = layoutGroup(location);
  const [chatRequest, setChatRequest] = useState(0);

  const openChat = () => setChatRequest(n => n + 1);
  const chatLauncher = <ShrimpLauncher onOpen={openChat} pending={chatRequest > 0} />;

  // Initialize Meta Pixel (deferred to idle callback for performance)
  useMetaPixelInit();
  useMetaPageView();

  // Standalone pages that should NOT show global UI (chatbot, FAB, scroll progress, etc.)
  const isStandalonePage = ['/links', '/temperature-guide', '/checkout', '/designs'].includes(location) || location.startsWith('/invoice/');
  const shouldLoadHostedAnalytics = isHostedAnalyticsOrigin();

  useEffect(() => {
    // Defer GA + PostHog init to after first idle to reduce TBT
    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => { initGA(); initPostHog(); }, { timeout: 4000 });
    } else {
      setTimeout(() => { initGA(); initPostHog(); }, 3000);
    }
  }, []);

  return (
    // reducedMotion="user" makes every framer-motion component in the tree
    // (page reveals, product showcases, wishlist/cart micro-interactions,
    // notifications, etc.) automatically honour the OS "reduce motion"
    // setting — no per-component edits needed. Purely CSS-driven motion is
    // covered separately by the global rule in client/src/index.css.
    <MotionConfig reducedMotion="always" transition={{ duration: 0 }}>
    <QueryClientProvider client={queryClient}>
      <ShippingFeeProvider>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>

            <ComparisonProvider>
              <NavbarPreferencesProvider>
                <TooltipProvider>
                <FlowGateProvider>
                  {shouldLoadHostedAnalytics && (
                    <IdleMount timeout={4500}>
                      <Suspense fallback={null}>
                        <Analytics />
                        <SpeedInsights />
                      </Suspense>
                    </IdleMount>
                  )}
                  <DeferredThirdPartyAnalytics />
                  <DeferredSentryInit />
                  <PageViewTracker />
                  <NavigationScrollReset />
                  {/* Skip to main content for keyboard navigation */}
                  {group !== 'bare' && (
                    <SkipToMainLink />
                  )}
                  {!isStandalonePage && (
                    <IdleMount timeout={30000}>
                      <Suspense fallback={null}>
                        <ScrollProgress />
                      </Suspense>
                    </IdleMount>
                  )}
                  {!isStandalonePage && (
                    <IdleMount timeout={30000}>
                      <Suspense fallback={null}>
                        <FloatingActionButton />
                      </Suspense>
                    </IdleMount>
                  )}

                  <IdleMount timeout={22000}>
                    <Suspense fallback={null}>
                      <UpdateBanner />
                      <OfflineIndicator />
                    </Suspense>
                  </IdleMount>

                  <Toaster />
                  {/* No snow on product pages: the flakes fall over the price and the text people came to read. */}
                  {!isStandalonePage && !location.startsWith("/admin") && !/^\/products\/./.test(location) && (
                    <IdleMount timeout={1500}>
                      <Suspense fallback={null}>
                        <WinterSnow />
                      </Suspense>
                    </IdleMount>
                  )}
                  {!isStandalonePage && (
                    <Suspense fallback={null}>
                      <AuthenticatedBirthdayCelebration />
                    </Suspense>
                  )}
                  {!isStandalonePage && (
                    <IdleMount timeout={30000} requested={chatRequest > 0} fallback={chatLauncher}>
                      <Suspense fallback={chatLauncher}>
                        <AIChatBot openRequest={chatRequest} />
                      </Suspense>
                    </IdleMount>
                  )}
                  <div className="flex min-h-screen flex-col" style={{ ['--aq-header-h' as string]: group === 'bare' ? '0px' : '4rem' }}>
                    {group !== 'bare' && <Navbar onOpenAssistant={isStandalonePage ? undefined : openChat} />}
                    {/* Pages without the global navbar (guides, checkout, wizard) still
                        need a reachable language control; keep it out of the admin
                        app and invoices, which are not customer-facing. */}
                    {group === 'bare' && !location.startsWith('/admin') && !location.startsWith('/invoice/') && (
                      <div
                        // Checkout: sit under the page instead of floating over the total and payment choices.
                        className={location === "/checkout"
                          ? "order-last flex justify-center pb-6 print:hidden"
                          : "fixed bottom-4 start-4 z-40 print:hidden"}
                        data-testid="floating-language-switcher"
                      >
                        <LanguageSwitcher />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col">
                      <Router />
                    </div>
                    {group === 'standard' && <Footer />}
                  </div>
                  {!isStandalonePage && (
                    <Suspense fallback={null}>
                      <DeferredOnboardingTour />
                    </Suspense>
                  )}
                  {!isStandalonePage && (
                    <IdleMount timeout={30000}>
                      <Suspense fallback={null}>
                        <InstallPrompt className="fixed bottom-20 left-4 right-4 z-40 max-w-sm mx-auto" />
                      </Suspense>
                    </IdleMount>
                  )}
                </FlowGateProvider>
                </TooltipProvider>
              </NavbarPreferencesProvider>
            </ComparisonProvider>

          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
      </ShippingFeeProvider>
    </QueryClientProvider>
    </MotionConfig>
  );
}

// The per-tab view-session id now lives in lib/client-session.ts so the search path can use the
// SAME id. See that file for why the key is not `aq_sid`.

// Track page views on route changes + dwell time
function PageViewTracker() {
  const [location] = useLocation();

  // Refs to track current page view state without causing re-renders
  const viewIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const locationRef = useRef<string>(location);

  // Send duration for the previous page view
  const sendDuration = useCallback(() => {
    const vid = viewIdRef.current;
    if (!vid) return;
    const durationSec = Math.round((Date.now() - startTimeRef.current) / 1000);
    if (durationSec < 1) return; // ignore sub-second visits

    // Use sendBeacon for reliability on tab close, fallback to fetch
    const payload = JSON.stringify({ viewId: vid, duration: durationSec });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/analytics/update-visit", new Blob([payload], { type: "application/json" }));
    } else {
      fetch("/api/analytics/update-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
    viewIdRef.current = null;
  }, []);

  // Handle tab visibility changes (send duration when tab is hidden/closed)
  useEffect(() => {
    const handleVisChange = () => {
      if (document.visibilityState === "hidden") sendDuration();
    };
    document.addEventListener("visibilitychange", handleVisChange);
    return () => document.removeEventListener("visibilitychange", handleVisChange);
  }, [sendDuration]);

  useEffect(() => {
    // Send duration for the PREVIOUS page before tracking the new one
    const prevLocation = locationRef.current;
    if (prevLocation !== location) {
      sendDuration();
    }
    locationRef.current = location;

    // Bootstrap catches an external tagged arrival. This also catches tagged links
    // opened by client-side navigation without a document reload.
    captureAttributionFromUrl();
    trackPageView(location);
    phTrackPageView(location);

    // ── Start new page view tracking ──────────────────────────
    startTimeRef.current = Date.now();
    viewIdRef.current = null;

    const trackVisit = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const utmSource   = params.get("utm_source")   ?? undefined;
        const utmMedium   = params.get("utm_medium")   ?? undefined;
        const utmCampaign = params.get("utm_campaign") ?? undefined;
        const referrer    = document.referrer || undefined;
        const clientSessionId = getClientSessionId();

        fetch("/api/analytics/track-visit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ pagePath: location, referrer, utmSource, utmMedium, utmCampaign, clientSessionId }),
        })
          .then(r => r.json())
          .then(data => { if (data?.viewId) viewIdRef.current = data.viewId; })
          .catch(() => {});
      } catch { /* never crash the app */ }
    };

    let idleId: number | undefined;
    const visitTimer = window.setTimeout(() => {
      idleId = (window as any).requestIdleCallback?.(trackVisit, { timeout: 2500 });
      if (!idleId) trackVisit();
    }, 5000);

    // ── Presence system — real-time "who's on which page" ────────────────────
    const sid = getClientSessionId();
    const presencePayload = JSON.stringify({ sessionId: sid, pagePath: location });
    const leavePayload    = JSON.stringify({ sessionId: sid });

    const stopPresence = startVisiblePresence({
      enter: () => {
        fetch("/api/analytics/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: presencePayload,
        }).catch(() => {});
      },
      heartbeat: () => {
        fetch("/api/analytics/heartbeat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: presencePayload,
        }).catch(() => {});
      },
      leave: () => {
        navigator.sendBeacon("/api/analytics/presence/leave",
          new Blob([leavePayload], { type: "application/json" }));
      },
    });

    return () => {
      window.clearTimeout(visitTimer);
      stopPresence();
      if (idleId) (window as any).cancelIdleCallback(idleId);
    };
  }, [location, sendDuration]);

  return null;
}

function hasSeenInitLoader() {
  try {
    if (typeof window === "undefined") return true;
    return window.sessionStorage.getItem("aq_init") === "1";
  } catch {
    return false;
  }
}

function markInitLoaderSeen() {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem("aq_init", "1");
  } catch {
    // Storage can be unavailable in private/sandboxed browser contexts.
  }
}

// Aurora init loader shown once per session (first paint only), then AppShell takes over
function App({ hasInitialShell = false }: { hasInitialShell?: boolean }) {
  const [initDone, setInitDone] = useState(() => hasInitialShell || hasSeenInitLoader());
  const handleInitDone = useCallback(() => {
    markInitLoaderSeen();
    setInitDone(true);
  }, []);

  if (!initDone) return <AppInitLoader onDone={handleInitDone} />;
  return (
    <LocaleProvider>
      <AppShell />
    </LocaleProvider>
  );
}

export default App;
