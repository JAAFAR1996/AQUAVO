import { customerShippingFee, DEFAULT_CUSTOMER_SHIPPING_FEE_IQD } from "../shared/store-policy.js";
import type { Server } from "http";
import express from "express";
import { createProductRouter } from "./routes/products.js";
import { createOrderRouter } from "./routes/orders.js";
import { createProductionTestCheckoutRouter, createProductionTestAdminRouter } from "./routes/production-test-orders.js";
import { createWaylRouter } from "./routes/wayl.js";
import { createPaymentPageRouter } from "./routes/payment-pages.js";
import alwaseetPublicTrackingRouter from "./routes/alwaseet-public-tracking.js";
import { createUserRouter } from "./routes/users.js";
import { createGalleryRouter } from "./routes/gallery.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAdminOrderPurgeRouter } from "./routes/admin-order-purge.js";
import { createAdminOrderArchiveRouter } from "./routes/admin-order-archive.js";
import { createAdminOrdersV2Router } from "./routes/admin-orders-v2.js";
import { createCustomerMessagingAdminRouter } from "./routes/customer-messaging-admin.js";
import { createWhatsAppWebhookRouter } from "./routes/whatsapp-webhook.js";
import { createAccountingAutomaticReturnsV2Router } from "./routes/accounting-automatic-returns-v2.js";
import { createAccountingMonthlyPositionV2Router } from "./routes/accounting-monthly-position-v2.js";
import { createAccountingSetupV2Router } from "./routes/accounting-setup-v2.js";
import { createAccountingSmartCarrierV2Router } from "./routes/accounting-smart-carrier-v2.js";
import { createAccountingCarrierCorrectionV2Router } from "./routes/accounting-carrier-correction-v2.js";
import { createAccountingOperationsV2Router } from "./routes/accounting-operations-v2.js";
import { createAccountingV2Router } from "./routes/accounting-v2.js";
import { createTreasuryV1Router } from "./routes/treasury-v1.js";
import { createCanonicalPackagingAccountingRouter } from "./routes/accounting-packaging-canonical.js";
import { createInvoiceV2Router } from "./routes/invoice-v2.js";
import { createSystemRouter } from "./routes/system.js";
import { createFishRouter } from "./routes/fish.js";
import { createReviewsRouter } from "./routes/reviews.js";
import { createCartRouter } from "./routes/cart.js";
import { createFavoritesRouter } from "./routes/favorites.js";
import { createCouponRouter } from "./routes/coupons.js";
import { createBirthdayRouter } from "./routes/birthday.js";
import { createNewsletterRouter } from "./routes/newsletter.js";
import { createReferralRouter } from "./routes/referral.js";
import { createSecurityRouter } from "./routes/security.js";
import { createAdminTranslationsRouter } from "./routes/admin-translations.js";
import { createLoyaltyRouter } from "./routes/loyalty.js";
import { createAccountingEvidenceUploadV2Router } from "./routes/accounting-evidence-upload-v2.js";
import { createUploadRouter } from "./routes/upload.js";
import { createAnalyticsRouter } from "./routes/analytics.js";
import { createAccurateAdminAnalyticsRouter } from "./routes/admin-analytics-accurate.js";
import { createBusinessIntelligenceRouter } from "./routes/business-intelligence.js";
import { createGrowthAdminRouter, createGrowthPublicRouter } from "./routes/growth-operating-system.js";
import { createNotificationsRouter } from "./routes/notifications.js";
import journeyRoutes from "./routes/journey.js";
import aiRoutes from "./routes/ai.js";
import aiAdvancedRoutes from "./routes/ai-advanced.js";
import aiSettingsRoutes from "./routes/ai-settings.js";
import pricingSafetyRoutes from "./routes/pricing-safety.js";
import pricingTruthOverrideRoutes from "./routes/pricing-truth-override.js";
import pricingRoutes from "./routes/pricing.js";
import metadataRoutes from "./routes/metadata.js";
import earlyAccessRoutes from "./routes/early-access.js";
import partnersRoutes from "./routes/partners.js";
import blogRouter from "./routes/blog.js";
import aiMonitorRouter from "./routes/ai-monitor.js";
import aiLearningsRouter from "./routes/ai-learnings.js";
import cronRouter from "./routes/cron.js";
import fishPatientsRouter from "./routes/fish-patients.js";
import aiBoardRouter from "./routes/ai-board.js";
import simulationRouter from "./routes/simulation.js";
import miroFishRouter from "./routes/mirofish.js";
import capiRouter from "./routes/capi.js";
import { createAdminInvoicesRouter } from "./routes/admin-invoices.js";
import { createAccountingRouter } from "./routes/accounting.js";
import { createExpensesRouter } from "./routes/expenses.js";
import { createInvoiceRouter } from "./routes/invoice.js";
import { createFinanceAuditRouter } from "./routes/finance-audit.js";
import fulfillmentAdminRouter from "./routes/fulfillment-admin.js";
import packagingSmartPlanRouter from "./routes/packaging-smart-plan.js";
import packagingAdminRouter from "./routes/packaging-admin.js";
import preparationInventoryRouter from "./routes/preparation-inventory.js";
import cartonOnboardingRouter from "./routes/carton-onboarding.js";
import { lazyRouter } from "./utils/lazy-router.js";
import { createOAuthRouter } from "./routes/oauth.js";
import { createAgentDiscoveryRouter } from "./routes/agent-discovery.js";
import { createA2ARouter } from "./routes/a2a.js";
import { createAgentAuthRouter } from "./routes/agent-auth.js";
import { storage } from "./storage/index.js";

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

export async function registerRoutes(httpServer: Server, app: express.Application): Promise<Server> {
  app.get("/api/settings/shipping", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const stored = await storage.getSetting("shipping_fee");
      res.json({ shippingFee: customerShippingFee(stored) });
    } catch {
      res.json({ shippingFee: DEFAULT_CUSTOMER_SHIPPING_FEE_IQD });
    }
  });

  app.use("/api/fish", createFishRouter(storage));
  app.use("/api/products", createProductRouter());
  // Carrier tracking is intentionally mounted before the legacy orders router.
  // It owns only /track/* and never changes order/finance/fulfillment state.
  app.use("/api/orders", alwaseetPublicTrackingRouter);
  app.use("/api/orders", createProductionTestCheckoutRouter());
  app.use("/api/orders", createOrderRouter());
  app.use("/api/payments/wayl", createWaylRouter());
  app.use("/payment", createPaymentPageRouter());

  // Public Meta callback: no session/admin auth. POST authenticity is enforced
  // inside the router with X-Hub-Signature-256 over the captured raw body.
  app.use("/api/webhooks/whatsapp", createWhatsAppWebhookRouter());

  // Purge and archive/list handling are deliberately isolated from Accounting V2.
  // Purge has its own explicit /purge endpoint; archive keeps the compatibility
  // DELETE route and remains mounted before the legacy hard-delete handler.
  app.use("/api/admin", createAdminOrderPurgeRouter());
  app.use("/api/admin", createAdminOrderArchiveRouter());
  app.use("/api/admin", createProductionTestAdminRouter());
  app.use("/api/admin", createAdminOrdersV2Router());
  app.use("/api/admin", createCustomerMessagingAdminRouter());
  app.use("/api/admin", createAdminRouter());
  app.use("/api/admin/security", createSecurityRouter());
  app.use("/api/admin/translations", createAdminTranslationsRouter());
  app.use("/api/admin/analytics", createAccurateAdminAnalyticsRouter());
  app.use("/api/admin/business-intelligence", createBusinessIntelligenceRouter());
  app.use("/api/admin/growth-os", createGrowthAdminRouter());

  app.use("/api/analytics", async (req, res, next) => {
    const trackingEndpoints = new Set(["/track-visit", "/presence", "/heartbeat", "/presence/leave"]);
    if (!trackingEndpoints.has(req.path)) { next(); return; }
    const pagePath = typeof req.body?.pagePath === "string" ? req.body.pagePath : "";
    if (pagePath.startsWith("/admin")) { res.json({ ok: true, skipped: "admin" }); return; }
    const userId = req.session?.userId;
    if (userId) {
      try {
        const user = await storage.getUser(userId);
        if (user?.role === "admin") { res.json({ ok: true, skipped: "admin" }); return; }
      } catch {
        // Tracking must not break navigation.
      }
    }
    next();
  });
  app.use("/api/analytics", createAnalyticsRouter());
  app.use("/api/growth", createGrowthPublicRouter());
  app.use("/api/notifications", createNotificationsRouter());
  app.use("/api/gallery", createGalleryRouter());
  app.use("/api/referral", createReferralRouter());
  app.use("/api/loyalty", createLoyaltyRouter());

  app.use("/", createOAuthRouter());
  // Public discovery metadata must be mounted before the protected MCP router
  // and before system.ts legacy 410 compatibility guards.
  app.use("/", createAgentDiscoveryRouter());
  app.use("/", createA2ARouter());
  app.use("/", createAgentAuthRouter());
  app.use("/api/mcp", lazyRouter(async () => (await import("./routes/mcp.js")).createMcpRouter()));
  const systemRouter = createSystemRouter();
  app.use("/api/system", systemRouter);
  app.use("/", systemRouter);

  app.use("/api", createUserRouter());
  app.use("/api", createReviewsRouter());
  app.use("/api/cart", createCartRouter());
  app.use("/api/favorites", createFavoritesRouter());
  app.use("/api/coupons", createCouponRouter());
  app.use("/api/birthday", createBirthdayRouter());
  app.use("/api/newsletter", createNewsletterRouter(storage));
  app.use("/api/upload", createAccountingEvidenceUploadV2Router());
  app.use("/api/upload", createUploadRouter());

  app.use(journeyRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/ai", aiSettingsRoutes);
  app.use("/api/ai-advanced", aiAdvancedRoutes);
  app.use("/api/admin/ai-monitor", aiMonitorRouter);
  app.use("/api/admin/ai-learnings", aiLearningsRouter);
  app.use("/api/pricing", pricingSafetyRoutes);
  app.use("/api/pricing", pricingTruthOverrideRoutes);
  app.use("/api/pricing", pricingRoutes);
  app.use("/api/metadata", metadataRoutes);
  app.use("/api/early-access", earlyAccessRoutes);
  app.use("/api/partners", partnersRoutes);
  app.use("/api/blog", blogRouter);
  app.use("/api/cron", cronRouter);
  app.use("/api/fish-patients", fishPatientsRouter);
  app.use("/api/ai-board", aiBoardRouter);
  app.use("/api/simulation", simulationRouter);
  app.use("/api/mirofish", miroFishRouter);
  app.use("/api/capi", capiRouter);

  app.use("/api/admin/invoices", createAdminInvoicesRouter());
  app.use("/api/admin/accounting", createAccountingAutomaticReturnsV2Router());
  app.use("/api/admin/accounting", createAccountingMonthlyPositionV2Router());
  app.use("/api/admin/accounting", createAccountingSetupV2Router());
  app.use("/api/admin/accounting", createAccountingSmartCarrierV2Router());
  app.use("/api/admin/accounting", createAccountingCarrierCorrectionV2Router());
  app.use("/api/admin/accounting", createAccountingOperationsV2Router());
  app.use("/api/admin/accounting", createAccountingV2Router());
  app.use("/api/admin/accounting", createTreasuryV1Router());
  // Owns only the legacy dashboard endpoints whose packaging maths depended on
  // orders.box_cost. The remaining legacy accounting routes still fall through.
  app.use("/api/admin/accounting", createCanonicalPackagingAccountingRouter());
  app.use("/api/admin/accounting", createAccountingRouter());
  app.use("/api/admin/expenses", createExpensesRouter());

  app.use("/api/invoice", createInvoiceV2Router());
  app.use("/api/invoice", createInvoiceRouter());
  app.use("/api/admin/finance", createFinanceAuditRouter());
  app.use("/api/admin/fulfillment", fulfillmentAdminRouter);
  app.use("/api/admin/packaging", cartonOnboardingRouter);
  app.use("/api/admin/packaging", preparationInventoryRouter);
  // Smart recommendations reuse owner-entered historic measurements when the
  // canonical packing table is incomplete. Canonical validated plans still fall
  // through to packagingAdminRouter and keep the original safety boundary.
  app.use("/api/admin/packaging", packagingSmartPlanRouter);
  app.use("/api/admin/packaging", packagingAdminRouter);

  app.use("/api", (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("API Error:", err);
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal server error";
    if (err.name === "ZodError") { res.status(400).json({ message: "Validation error", errors: err.issues }); return; }
    res.status(status).json({ message });
  });
  app.use("/api", (_req: express.Request, res: express.Response) => {
    res.status(404).json({ message: "Not Found" });
  });
  return httpServer;
}