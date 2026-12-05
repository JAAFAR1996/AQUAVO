import express, { type NextFunction, type Request, type Response } from "express";
import type { IncomingMessage } from "node:http";

const WEBHOOK_PATH = "/api/payments/wayl/webhook";

function pathname(value: string): string {
  try {
    return value.startsWith("http://") || value.startsWith("https://")
      ? new URL(value).pathname
      : value.split("?", 1)[0];
  } catch {
    return "";
  }
}

function isWaylWebhook(req: Request): boolean {
  const directPath = pathname(req.originalUrl || req.url);
  if (directPath === WEBHOOK_PATH || directPath === `${WEBHOOK_PATH}/`) return true;

  // Only consult rewrite headers for Vercel's internal handler. A header on an
  // unrelated public route must not enable text/plain JSON parsing there.
  if (directPath !== "/api/index" && directPath !== "/api/index/") return false;
  const rewrittenPath = pathname(
    req.get("x-invoke-path")
      || req.get("x-vercel-original-url")
      || req.get("x-original-url")
      || req.get("x-forwarded-uri")
      || "",
  );
  return rewrittenPath === WEBHOOK_PATH || rewrittenPath === `${WEBHOOK_PATH}/`;
}

// Wayl's official example sends JSON with Content-Type: text/plain:
// https://wayl.io/docs and https://wayl.io/images/docs/link-webhook-example.png
// Parse only this callback before the generic JSON parser, preserving the bytes
// used by the existing HMAC check. Do not inflate compressed input before signing.
const parseBody = express.json({
  limit: "256kb",
  inflate: false,
  type: ["application/json", "text/plain"],
  verify(req: IncomingMessage & { rawBody?: Buffer }, _res, body) {
    req.rawBody = body;
  },
});

export function waylWebhookBodyParser(req: Request, res: Response, next: NextFunction) {
  if (req.method !== "POST" || !isWaylWebhook(req)) return next();
  return parseBody(req, res, next);
}
