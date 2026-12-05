import { createHmac } from "node:crypto";
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findSecret: vi.fn(),
  verifyAndSync: vi.fn(),
}));

vi.mock("../db.js", () => ({ db: null }));
vi.mock("../middleware/auth.js", () => ({ getSession: vi.fn() }));
vi.mock("../middleware/rate-limit.js", () => ({
  orderLimiter: vi.fn((_req: Request, _res: Response, next: NextFunction) => next()),
}));
vi.mock("../services/authenticated-session.js", () => ({ persistCheckoutSession: vi.fn() }));
vi.mock("../services/whatsapp-lifecycle.js", () => ({ recordCheckoutWhatsAppMarketingOptIn: vi.fn() }));
vi.mock("../services/wayl-order-payment.js", () => ({
  findWebhookSecretForReference: mocks.findSecret,
  verifyAndSyncWaylPayment: mocks.verifyAndSync,
  getVerifiedPaymentState: vi.fn(),
  prepareOnlineOrder: vi.fn(),
  recordWaylVerificationDiagnostic: vi.fn(),
  retryWaylPayment: vi.fn(),
  startWaylPaymentForOrder: vi.fn(),
}));

import { waylWebhookBodyParser } from "../middleware/wayl-webhook-body.js";
import { createWaylRouter } from "../routes/wayl.js";

const endpoint = "/api/payments/wayl/webhook";
const referenceId = "synthetic-order-reference";
const secret = "synthetic-webhook-test-secret";
const body = ` {\n  "referenceId": "${referenceId}",\n  "paymentStatus": "Paid", "total": 60500, "note": "اختبار"\n}\n`;
const sign = (rawBody: string) => createHmac("sha256", secret).update(rawBody).digest("hex");

// Use the production body middleware and actual Wayl router/HMAC implementation.
// Only service side effects are mocked; no database, gateway or message is used.
const app = express();
app.use(waylWebhookBodyParser);
app.use(express.json({
  limit: "10mb",
  verify(req, _res, rawBody) {
    (req as typeof req & { rawBody?: Buffer }).rawBody = rawBody;
  },
}));
app.use("/api/payments/wayl", createWaylRouter());
app.post(["/api/unrelated", "/api/index", `${endpoint}-other`], (req, res) => {
  res.json({ body: req.body, hasRawBody: Buffer.isBuffer(req.rawBody) });
});
const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const status = (error as { status?: number }).status ?? 500;
  res.status(status).json({ ok: false });
};
app.use(errorHandler);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.findSecret.mockResolvedValue({ secret });
  // Even a signed webhook reporting Paid cannot determine the final state.
  mocks.verifyAndSync.mockResolvedValue({ paymentStatus: "pending" });
});

afterEach(() => vi.restoreAllMocks());

describe("Wayl webhook body compatibility and authentication", () => {
  it.each(["application/json", "text/plain", "text/plain; charset=utf-8"])(
    "accepts signed %s JSON and preserves whitespace and Unicode for HMAC",
    async (contentType) => {
      const response = await request(app)
        .post(endpoint)
        .set("Content-Type", contentType)
        .set("x-wayl-signature-256", sign(body))
        .send(body);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ok: true, status: "pending" });
      expect(mocks.findSecret).toHaveBeenCalledExactlyOnceWith(referenceId);
      expect(mocks.verifyAndSync).toHaveBeenCalledExactlyOnceWith(referenceId);
    },
  );

  it("rejects a signature over reserialized JSON before provider verification", async () => {
    const response = await request(app)
      .post(endpoint)
      .set("Content-Type", "text/plain; charset=utf-8")
      .set("x-wayl-signature-256", sign(JSON.stringify(JSON.parse(body))))
      .send(body);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("invalid_signature");
    expect(mocks.verifyAndSync).not.toHaveBeenCalled();
  });

  it.each(["application/json", "text/plain; charset=utf-8"])(
    "rejects malformed %s JSON before reading a secret or calling the provider",
    async (contentType) => {
      const malformed = '{"referenceId":';
      const response = await request(app)
        .post(endpoint)
        .set("Content-Type", contentType)
        .set("x-wayl-signature-256", sign(malformed))
        .send(malformed);

      expect(response.status).toBe(400);
      expect(mocks.findSecret).not.toHaveBeenCalled();
      expect(mocks.verifyAndSync).not.toHaveBeenCalled();
    },
  );

  it("rejects a missing body without invoking provider verification", async () => {
    const response = await request(app).post(endpoint).set("Content-Type", "text/plain");

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("raw_body_unavailable");
    expect(mocks.findSecret).not.toHaveBeenCalled();
    expect(mocks.verifyAndSync).not.toHaveBeenCalled();
  });

  it("rejects a missing signature before invoking provider verification", async () => {
    const response = await request(app).post(endpoint).set("Content-Type", "text/plain").send(body);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("invalid_signature");
    expect(mocks.verifyAndSync).not.toHaveBeenCalled();
  });

  it("bounds the callback body before any payment lookup or verification", async () => {
    const oversized = JSON.stringify({ referenceId, padding: "x".repeat(256 * 1024) });
    const response = await request(app)
      .post(endpoint)
      .set("Content-Type", "text/plain")
      .set("x-wayl-signature-256", sign(oversized))
      .send(oversized);

    expect(response.status).toBe(413);
    expect(mocks.findSecret).not.toHaveBeenCalled();
    expect(mocks.verifyAndSync).not.toHaveBeenCalled();
  });

  it("rejects compressed content instead of altering the bytes used by HMAC", async () => {
    const response = await request(app)
      .post(endpoint)
      .set("Content-Type", "text/plain")
      .set("Content-Encoding", "gzip")
      .set("x-wayl-signature-256", sign(body))
      .send(body);

    expect(response.status).toBe(415);
    expect(mocks.findSecret).not.toHaveBeenCalled();
    expect(mocks.verifyAndSync).not.toHaveBeenCalled();
  });
});

describe("Wayl parser scope", () => {
  it.each(["/api/unrelated", `${endpoint}-other`])(
    "does not parse text/plain on %s, even with a spoofed rewrite header",
    async (path) => {
      const response = await request(app)
        .post(path)
        .set("Content-Type", "text/plain")
        .set("x-invoke-path", endpoint)
        .send(body);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ body: {}, hasRawBody: false });
      expect(mocks.findSecret).not.toHaveBeenCalled();
      expect(mocks.verifyAndSync).not.toHaveBeenCalled();
    },
  );

  it("keeps generic application/json parsing on other routes", async () => {
    const response = await request(app).post("/api/unrelated").send({ value: "unchanged" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ body: { value: "unchanged" }, hasRawBody: true });
  });

  it("recognizes the exact Vercel webhook rewrite with a query and trailing slash", async () => {
    const response = await request(app)
      .post("/api/index")
      .set("Content-Type", "text/plain; charset=utf-8")
      .set("x-invoke-path", `${endpoint}/?delivery=synthetic`)
      .send(body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ body: JSON.parse(body), hasRawBody: true });
  });

  it("does not parse text/plain when the Vercel handler targets a different route", async () => {
    const response = await request(app)
      .post("/api/index")
      .set("Content-Type", "text/plain")
      .set("x-invoke-path", "/api/unrelated")
      .send(body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ body: {}, hasRawBody: false });
  });
});
