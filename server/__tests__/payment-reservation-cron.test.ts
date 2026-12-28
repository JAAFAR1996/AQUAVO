import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  releaseReservations: vi.fn(),
  outbox: vi.fn(),
  deliveryCare: vi.fn(),
  reconcileWayl: vi.fn(),
  log: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("../cron/scheduled-jobs.js", () => ({ triggerJob: vi.fn() }));
vi.mock("../services/ai-monitor.js", () => ({ aiMonitor: { log: mocks.log, logError: mocks.logError } }));
vi.mock("../db.js", () => ({ getDb: vi.fn() }));
vi.mock("../services/accounting-auto-close-v2.js", () => ({ runAutomaticPeriodClose: vi.fn() }));
vi.mock("../services/customer-messaging.js", () => ({ runDueDeliveryCareJobs: mocks.deliveryCare }));
vi.mock("../services/whatsapp-delivery-care-button-inbox.js", () => ({ cleanupDeliveryCareButtonInbox: vi.fn(async () => 0) }));
vi.mock("../services/whatsapp-delivery-care-recovery.js", () => ({ runResilientDeliveryCareAutoReplyRecovery: vi.fn(async () => ({})) }));
vi.mock("../services/whatsapp-provider-status.js", () => ({ cleanupWhatsAppProviderStatusEvents: vi.fn(async () => 0) }));
vi.mock("../services/whatsapp-customer-text-replies.js", () => ({ runPendingWhatsAppCustomerTextAlerts: vi.fn(async () => ({})) }));
vi.mock("../services/groq-finance-audit-resilient.js", () => ({ runResilientFinanceAudit: vi.fn() }));
vi.mock("../services/smart-notifications.js", () => ({ smartNotifications: {} }));
vi.mock("../services/payment-maintenance.js", () => ({
  releaseExpiredPaymentReservations: mocks.releaseReservations,
  processPaymentOutbox: mocks.outbox,
  runPaymentMaintenance: vi.fn(),
}));
vi.mock("../services/wayl-order-payment.js", () => ({ reconcilePendingWaylPayments: mocks.reconcileWayl }));
vi.mock("../services/business-intelligence.js", () => ({ refreshBusinessSnapshot: vi.fn() }));
vi.mock("../services/growth-operating-system.js", () => ({ refreshGrowthOs: vi.fn() }));
vi.mock("../services/whatsapp-lifecycle.js", () => ({
  cleanupLifecycleReplyInbox: vi.fn(async () => 0),
  reconcilePendingLifecycleReplies: vi.fn(async () => 0),
  runDueLifecycleWhatsAppJobs: vi.fn(async () => ({})),
}));
vi.mock("../security/github-actions-oidc.js", () => ({ verifyGitHubActionsCronToken: vi.fn(async () => ({ ok: false, reason: "test" })) }));
vi.mock("../security/neon-scheduler-token.js", () => ({ verifyNeonSchedulerToken: vi.fn(async () => ({ ok: false, reason: "test" })) }));
vi.mock("../services/analytics-tracker.js", () => ({ analyticsTracker: {} }));

import cronRouter from "../routes/cron.js";

const app = express().use("/api/cron", cronRouter);
const endpoint = "/api/cron/customer-messaging";
const token = "payment-reservation-cron-test";
const pendingRecovery = { checked: 1, paid: 0, review: 0, pending: 1, errors: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CRON_SECRET", token);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.releaseReservations.mockResolvedValue(1);
  mocks.outbox.mockResolvedValue({ processed: 1, failed: 0 });
  mocks.deliveryCare.mockResolvedValue({ processed: 0, failed: 0 });
  mocks.reconcileWayl.mockResolvedValue({ ...pendingRecovery });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("scheduled payment reservation cleanup", () => {
  it("requires existing cron authorization before cleanup or payment recovery", async () => {
    const response = await request(app).get(endpoint);

    expect(response.status).toBe(403);
    expect(mocks.releaseReservations).not.toHaveBeenCalled();
    expect(mocks.deliveryCare).not.toHaveBeenCalled();
    expect(mocks.reconcileWayl).not.toHaveBeenCalled();
  });

  it("runs bounded cleanup before messaging and reports the independent pending Wayl result", async () => {
    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(mocks.releaseReservations).toHaveBeenCalledExactlyOnceWith(100);
    expect(mocks.releaseReservations.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.deliveryCare.mock.invocationCallOrder[0]);
    expect(mocks.reconcileWayl).toHaveBeenCalledExactlyOnceWith(1);
    expect(response.body).toMatchObject({
      success: true,
      releasedReservations: 1,
      reservationCleanupFailed: false,
      waylRecovery: pendingRecovery,
      waylRecoveryFailed: false,
    });
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({ releasedReservations: 1, reservationCleanupFailed: false }),
    }));
  });

  it("retries unsent order alerts every run, before messaging and independently of it", async () => {
    mocks.deliveryCare.mockRejectedValueOnce(new Error("messaging provider unavailable"));
    await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);
    expect(mocks.outbox).toHaveBeenCalledExactlyOnceWith(3);
    expect(mocks.outbox.mock.invocationCallOrder[0]).toBeLessThan(mocks.deliveryCare.mock.invocationCallOrder[0]);

    mocks.outbox.mockRejectedValueOnce(new Error("database unavailable"));
    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(mocks.deliveryCare).toHaveBeenCalledTimes(2);
  });

  it("cleans expired reservation rows even when the messaging provider fails", async () => {
    mocks.deliveryCare.mockRejectedValueOnce(new Error("messaging provider unavailable"));

    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(500);
    expect(mocks.releaseReservations).toHaveBeenCalledExactlyOnceWith(100);
    expect(response.body).toMatchObject({
      success: false,
      error: "CUSTOMER_MESSAGING_WORKER_FAILED",
      releasedReservations: 1,
      reservationCleanupFailed: false,
    });
    expect(mocks.logError).toHaveBeenCalledWith(expect.any(String), {}, expect.objectContaining({
      details: expect.objectContaining({ releasedReservations: 1, reservationCleanupFailed: false }),
    }));
  });

  it("reports cleanup failure while allowing messaging and Wayl verification to continue", async () => {
    mocks.releaseReservations.mockRejectedValueOnce(new Error("reservation cleanup unavailable"));

    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(mocks.deliveryCare).toHaveBeenCalledExactlyOnceWith(5);
    expect(mocks.reconcileWayl).toHaveBeenCalledExactlyOnceWith(1);
    expect(response.body).toMatchObject({
      success: false,
      releasedReservations: 0,
      reservationCleanupFailed: true,
      waylRecovery: pendingRecovery,
    });
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({ reservationCleanupFailed: true }),
    }));
  });

  it("keeps successful cleanup observable when the Wayl gateway is unavailable", async () => {
    mocks.reconcileWayl.mockRejectedValueOnce(new Error("Wayl verification unavailable"));

    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(mocks.releaseReservations).toHaveBeenCalledExactlyOnceWith(100);
    expect(response.body).toMatchObject({
      success: false,
      releasedReservations: 1,
      reservationCleanupFailed: false,
      waylRecovery: null,
      waylRecoveryFailed: true,
    });
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ success: false, level: "warning" }));
  });

  it("reports a failed payment attempt even when the recovery helper returns normally", async () => {
    const failedRecovery = { checked: 1, paid: 0, review: 0, pending: 0, errors: 1 };
    mocks.reconcileWayl.mockResolvedValueOnce(failedRecovery);

    const response = await request(app).get(endpoint).set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(mocks.deliveryCare).toHaveBeenCalledExactlyOnceWith(5);
    expect(response.body).toMatchObject({
      success: false,
      releasedReservations: 1,
      reservationCleanupFailed: false,
      waylRecovery: failedRecovery,
      waylRecoveryFailed: true,
    });
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      level: "warning",
      details: expect.objectContaining({ status: "payment_maintenance_failed", waylRecoveryFailed: true }),
    }));
  });
});
