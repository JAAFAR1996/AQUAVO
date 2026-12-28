import { Router, Request, Response, NextFunction } from "express";
import { triggerJob } from "../cron/scheduled-jobs.js";
import { aiMonitor } from "../services/ai-monitor.js";
import { getDb } from "../db.js";
import { runAutomaticPeriodClose } from "../services/accounting-auto-close-v2.js";
import { runDueDeliveryCareJobs } from "../services/customer-messaging.js";
import { runDueOrderUpdates } from "../services/customer-order-updates.js";
import { cleanupDeliveryCareButtonInbox } from "../services/whatsapp-delivery-care-button-inbox.js";
import { runResilientDeliveryCareAutoReplyRecovery } from "../services/whatsapp-delivery-care-recovery.js";
import { cleanupWhatsAppProviderStatusEvents } from "../services/whatsapp-provider-status.js";
import { runPendingWhatsAppCustomerTextAlerts } from "../services/whatsapp-customer-text-replies.js";
import { runResilientFinanceAudit } from "../services/groq-finance-audit-resilient.js";
import { smartNotifications } from "../services/smart-notifications.js";
import { processPaymentOutbox, releaseExpiredPaymentReservations, runPaymentMaintenance } from "../services/payment-maintenance.js";
import { reconcilePendingWaylPayments } from "../services/wayl-order-payment.js";
import { refreshBusinessSnapshot } from "../services/business-intelligence.js";
import { refreshGrowthOs } from "../services/growth-operating-system.js";
import {
  cleanupLifecycleReplyInbox,
  reconcilePendingLifecycleReplies,
  runDueLifecycleWhatsAppJobs,
} from "../services/whatsapp-lifecycle.js";
import { verifyGitHubActionsCronToken } from "../security/github-actions-oidc.js";
import { verifyNeonSchedulerToken } from "../security/neon-scheduler-token.js";
import { analyticsTracker } from "../services/analytics-tracker.js";

const router = Router();

function getCronBearer(req: Request): string | undefined {
  const authHeader = req.get("authorization");
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice("Bearer ".length);
  return req.get("x-cron-secret");
}

async function authorizeCronRequest(req: Request, res: Response): Promise<boolean> {
  const token = getCronBearer(req);
  const cronSecret = process.env.CRON_SECRET;

  // Vercel Cron authenticates the daily/weekly jobs with the deployment
  // CRON_SECRET. Keep that path unchanged.
  if (cronSecret && token === cronSecret) {
    res.locals.cronAuthSource = "vercel_cron_secret";
    return true;
  }

  // Customer messaging uses a reliable Neon Function Trigger as the primary
  // five-minute scheduler. GitHub Actions OIDC remains an independent fallback.
  // Both identities are scoped to this exact endpoint and fail closed.
  if (req.path === "/customer-messaging" && token) {
    const neon = await verifyNeonSchedulerToken(token);
    if (neon.ok) {
      res.locals.cronAuthSource = "neon_function_trigger";
      return true;
    }

    const oidc = await verifyGitHubActionsCronToken(token);
    if (oidc.ok) {
      res.locals.cronAuthSource = "github_actions_oidc";
      return true;
    }

    console.warn(
      `[Cron] Customer-messaging scheduler token rejected (neon=${neon.reason}, github=${oidc.reason})`,
    );
  }

  if (!cronSecret && process.env.NODE_ENV !== "production") {
    console.warn("[Cron] CRON_SECRET is not set; allowing cron request in non-production");
    return true;
  }

  console.warn("[Cron] Unauthorized cron request blocked");
  res.status(token ? 401 : 403).json({ error: token ? "Unauthorized" : "Forbidden" });
  return false;
}

function requireCronAuth(req: Request, res: Response, next: NextFunction): void {
  void authorizeCronRequest(req, res)
    .then((authorized) => {
      if (authorized) next();
    })
    .catch((error) => {
      console.error("[Cron] Authorization verification failed", error);
      if (!res.headersSent) res.status(403).json({ error: "Forbidden" });
    });
}
router.use(requireCronAuth);

router.get("/nightly", async (_req: Request, res: Response) => {
  console.log("[Cron] Starting nightly tasks...");
  const startTime = Date.now();
  const results: Record<string, { success: boolean; message: string; duration: number }> = {};
  let waylRecovery: Awaited<ReturnType<typeof reconcilePendingWaylPayments>> | null = null;
  try {
    waylRecovery = await reconcilePendingWaylPayments(1);
  } catch (error) {
    console.error('[Cron] Wayl recovery before reservation cleanup failed:', error);
  }
  let paymentMaintenance: Awaited<ReturnType<typeof runPaymentMaintenance>> | null = null;
  try {
    paymentMaintenance = await runPaymentMaintenance();
  } catch (error) {
    console.error("[Cron] Payment maintenance fallback failed:", error);
  }

  // Lifecycle hygiene: a cart becomes abandoned only after a full day without
  // any add/remove activity. No rows are deleted; the classification is durable.
  const abandonedCartSessions = await analyticsTracker.abandonStaleCartSessions(24);
  const tasks: Array<{ name: string; jobKey: Parameters<typeof triggerJob>[0] }> = [
    { name: "Embeddings", jobKey: "embeddings" },
    { name: "Predictions", jobKey: "predictions" },
    { name: "Churn Analysis", jobKey: "churn" },
    { name: "Conversions", jobKey: "conversions" },
    { name: "Smart Reminders", jobKey: "smart_reminders" },
  ];
  for (const task of tasks) {
    const taskStart = Date.now();
    try {
      if (task.jobKey === "smart_reminders") {
        const delivery = await smartNotifications.runAINotificationEngine();
        const success = delivery.pushFailed === 0;
        const duration = Date.now() - taskStart;
        const message = success
          ? `Smart reminders completed: ${delivery.pushSent} push sent`
          : `Smart reminders had delivery failures: ${delivery.pushSent} sent, ${delivery.pushFailed} failed`;
        results[task.name] = { success, message, duration };
        if (success) {
          aiMonitor.log({
            event: "cron_job",
            level: "info",
            success: true,
            responseTimeMs: duration,
            details: { job: task.jobKey, status: "completed", source: "vercel_cron", ...delivery },
          });
        } else {
          aiMonitor.logError(message, {}, {
            event: "cron_job",
            responseTimeMs: duration,
            details: { job: task.jobKey, status: "completed_with_delivery_failures", source: "vercel_cron", ...delivery },
          } as any);
        }
        continue;
      }

      const result = await triggerJob(task.jobKey);
      const duration = Date.now() - taskStart;
      results[task.name] = { success: result.success, message: result.message, duration };
      aiMonitor.log({ event: "cron_job", level: "info", success: result.success, responseTimeMs: duration, details: { job: task.jobKey, status: result.success ? "completed" : "failed", source: "vercel_cron" } });
    } catch (error) {
      const duration = Date.now() - taskStart;
      const message = error instanceof Error ? error.message : String(error);
      results[task.name] = { success: false, message, duration };
      aiMonitor.logError(`Vercel cron ${task.name} failed: ${message}`, {}, { event: "cron_job", responseTimeMs: duration, details: { job: task.jobKey, status: "failed", source: "vercel_cron" } } as any);
    }
  }
  const totalDuration = Date.now() - startTime;
  const successCount = Object.values(results).filter((result) => result.success).length;
  const allSucceeded = successCount === tasks.length;
  res.status(200).json({ success: allSucceeded, totalDuration, completed: `${successCount}/${tasks.length}`, paymentMaintenance, waylRecovery, abandonedCartSessions, results });
});

router.get("/weekly-blog", async (_req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const result = await triggerJob("autoblog");
    const duration = Date.now() - startTime;
    aiMonitor.log({ event: "cron_job", level: "info", success: result.success, responseTimeMs: duration, details: { job: "auto_blog", status: result.success ? "completed" : "failed", source: "vercel_cron" } });
    res.status(200).json({ success: result.success, message: result.message, duration });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ success: false, error: message });
  }
});

router.get("/email-campaigns", async (_req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const result = await triggerJob("email_campaigns");
    const duration = Date.now() - startTime;
    aiMonitor.log({ event: "cron_job", level: "info", success: result.success, responseTimeMs: duration, details: { job: "email_campaigns", status: result.success ? "completed" : "failed", source: "vercel_cron" } });
    res.status(200).json({ success: result.success, message: result.message, duration });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ success: false, error: message });
  }
});

/**
 * Runs every day. Automatic accounting close is always executed first and is
 * independent from the optional AI audit. PostgreSQL uses Asia/Baghdad and
 * exact calendar month boundaries, so the first run after a month ends closes
 * it when all blockers are zero; otherwise the next daily run retries.
 */
router.get("/finance-audit", async (_req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const db = getDb();
    const automaticClose = db ? await runAutomaticPeriodClose(db) : [];
    let businessIntelligence: unknown = null;
    try {
      businessIntelligence = db ? await refreshBusinessSnapshot() : { skipped: true, reason: "database_not_connected" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[Cron] Business OS snapshot failed:", message);
      businessIntelligence = { success: false, error: message };
    }

    let growthOs: unknown = null;
    try {
      growthOs = db ? await refreshGrowthOs() : { skipped: true, reason: "database_not_connected" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[Cron] Growth OS refresh failed:", message);
      growthOs = { success: false, error: message };
    }

    if (process.env.FINANCE_AI_AUDIT_ENABLED !== "true") {
      return res.status(200).json({
        success: true,
        automaticClose,
        businessIntelligence,
        growthOs,
        aiAudit: { skipped: true, reason: "FINANCE_AI_AUDIT_ENABLED is not set" },
        duration: Date.now() - startTime,
      });
    }

    const result = await runResilientFinanceAudit("vercel_cron");
    const duration = Date.now() - startTime;
    const success = !result.error;
    if (success) {
      aiMonitor.log({
        event: "cron_job",
        level: "info",
        success: true,
        responseTimeMs: duration,
        details: {
          job: "finance_audit",
          status: result.report?.overallStatus ?? "completed",
          source: "vercel_cron",
          automaticClose,
        },
      });
    } else {
      aiMonitor.logError(result.error || "Finance audit failed", {}, {
        event: "cron_job",
        responseTimeMs: duration,
        details: { job: "finance_audit", status: "failed", source: "vercel_cron", automaticClose },
      } as any);
    }
    return res.status(200).json({
      success,
      message: result.error ?? `Finance audit completed: ${result.report?.overallStatus ?? "ok"}`,
      automaticClose,
      businessIntelligence,
      growthOs,
      duration,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Cron] Finance close/audit failed: ${message}`);
    return res.status(500).json({ success: false, error: message });
  }
});

/**
 * Recovery worker for post-delivery WhatsApp care messages and their Quick Reply
 * auto-responses. Production is invoked by a protected external scheduler.
 */
router.get("/customer-messaging", async (_req: Request, res: Response) => {
  const startTime = Date.now();
  const schedulerSource=String(res.locals.cronAuthSource ?? "cron_auth");
  let releasedReservations = 0;
  let reservationCleanupFailed = false;
  try {
    // The inventory TTL expires independently of the chargeable Wayl link.
    // Update stale reservation rows every five minutes without changing payment
    // status, and before messaging so an unrelated provider failure cannot skip it.
    releasedReservations = await releaseExpiredPaymentReservations(100);
  } catch (error) {
    reservationCleanupFailed = true;
    console.error("[Cron] Payment reservation cleanup failed:", error);
  }
  // A new-order alert whose first attempt failed used to wait for the nightly job,
  // up to a day later. It runs before messaging so that a WhatsApp outage cannot
  // hold back the owner's own alert.
  let orderAlerts: Awaited<ReturnType<typeof processPaymentOutbox>> | null = null;
  try {
    orderAlerts = await processPaymentOutbox(3);
  } catch (error) {
    console.error("[Cron] Order alert retry failed:", error);
  }
  try {
    const result = await runDueDeliveryCareJobs(5);

    let orderUpdates: Awaited<ReturnType<typeof runDueOrderUpdates>> | null = null;
    let orderUpdatesFailed = false;
    try {
      orderUpdates = await runDueOrderUpdates(5);
    } catch {
      orderUpdatesFailed = true;
    }

    let lifecycle: Awaited<ReturnType<typeof runDueLifecycleWhatsAppJobs>> | null = null;
    let lifecycleFailed = false;
    try {
      lifecycle = await runDueLifecycleWhatsAppJobs(5);
    } catch {
      lifecycleFailed = true;
    }

    let lifecycleRepliesReconciled = 0;
    try {
      lifecycleRepliesReconciled = await reconcilePendingLifecycleReplies(25);
    } catch {
      // Reply inbox remains durable for a later worker invocation.
    }

    let autoReplies: Awaited<ReturnType<typeof runResilientDeliveryCareAutoReplyRecovery>> | null = null;
    let autoReplyRecoveryFailed = false;
    try {
      autoReplies = await runResilientDeliveryCareAutoReplyRecovery(5);
    } catch {
      autoReplyRecoveryFailed = true;
    }

    let customerTextAlerts: Awaited<ReturnType<typeof runPendingWhatsAppCustomerTextAlerts>> | null = null;
    let customerTextAlertsFailed = false;
    try {
      customerTextAlerts = await runPendingWhatsAppCustomerTextAlerts(20);
    } catch {
      customerTextAlertsFailed = true;
    }

    let providerEventsCleaned = 0;
    try {
      providerEventsCleaned = await cleanupWhatsAppProviderStatusEvents(500);
    } catch {
      // Maintenance only; never downgrade successful outbound recovery.
    }

    let buttonInboxEventsCleaned = 0;
    try {
      buttonInboxEventsCleaned = await cleanupDeliveryCareButtonInbox(500);
    } catch {
      // Maintenance only; pending events remain durable for a later invocation.
    }

    let lifecycleInboxEventsCleaned = 0;
    try {
      lifecycleInboxEventsCleaned = await cleanupLifecycleReplyInbox(500);
    } catch {
      // Maintenance only; pending events remain durable for a later invocation.
    }

    // Five-minute Neon scheduler is the recovery backstop for missed Wayl webhooks.
    // One bounded candidate per run; a provider failure never blocks messaging.
    let waylRecovery: Awaited<ReturnType<typeof reconcilePendingWaylPayments>> | null = null;
    let waylRecoveryFailed = false;
    try {
      waylRecovery = await reconcilePendingWaylPayments(1);
      waylRecoveryFailed = waylRecovery.errors > 0;
    } catch (error) {
      waylRecoveryFailed = true;
      console.error('[Cron] Wayl payment reconciliation failed:', error);
    }

    // Keep successful messaging work acknowledged, but expose a failed payment
    // recovery/cleanup in the response and monitoring instead of a false green.
    const success = !reservationCleanupFailed && !waylRecoveryFailed;
    const duration = Date.now() - startTime;
    aiMonitor.log({
      event: "cron_job",
      level: success ? "info" : "warning",
      success,
      responseTimeMs: duration,
      details: {
        job: "customer_messaging_delivery_care",
        status: success ? "completed" : "payment_maintenance_failed",
        source: schedulerSource,
        ...result,
        orderUpdates,
        orderUpdatesFailed,
        lifecycle,
        lifecycleFailed,
        lifecycleRepliesReconciled,
        autoReplies,
        autoReplyRecoveryFailed,
        customerTextAlerts,
        customerTextAlertsFailed,
        providerEventsCleaned,
        buttonInboxEventsCleaned,
        lifecycleInboxEventsCleaned,
        waylRecovery,
        waylRecoveryFailed,
        releasedReservations,
        reservationCleanupFailed,
        orderAlerts,
      },
    });
    return res.status(200).json({
      success,
      duration,
      ...result,
      lifecycle,
      lifecycleFailed,
      lifecycleRepliesReconciled,
      autoReplies,
      autoReplyRecoveryFailed,
      customerTextAlerts,
      customerTextAlertsFailed,
      providerEventsCleaned,
      buttonInboxEventsCleaned,
      lifecycleInboxEventsCleaned,
      waylRecovery,
      waylRecoveryFailed,
      releasedReservations,
      reservationCleanupFailed,
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    const message = error instanceof Error ? error.message : String(error);
    aiMonitor.logError(`Customer messaging retry worker failed: ${message}`, {}, {
      event: "cron_job",
      responseTimeMs: duration,
      details: {
        job: "customer_messaging_delivery_care", status: "failed", source: schedulerSource,
        releasedReservations, reservationCleanupFailed,
      },
    } as any);
    return res.status(500).json({
      success: false, error: "CUSTOMER_MESSAGING_WORKER_FAILED", duration,
      releasedReservations, reservationCleanupFailed,
    });
  }
});

router.get("/db-warmup", async (_req: Request, res: Response) => {
  try {
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    if (!db) return res.status(200).json({ status: "skip", message: "No DB configured" });
    const start = Date.now();
    await db.execute(sql`SELECT 1`);
    return res.status(200).json({ status: "warm", latencyMs: Date.now() - start, timestamp: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return res.status(200).json({ status: "cold", error: message });
  }
});

export default router;
