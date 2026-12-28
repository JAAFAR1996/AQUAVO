import "./suppress.js";
import "./env.js";

import * as Sentry from "@sentry/node";
import { setErrorReporter } from "./utils/error-reporting.js";

const ALWASEET_TOKEN_PATTERN = /([?&]token=)[^&#\s]+/gi;
function redactAlWaseetToken(value: string): string {
  if (!value.includes("api.alwaseet-iq.net") && !/[?&]token=/i.test(value)) return value;
  return value.replace(ALWASEET_TOKEN_PATTERN, "$1[REDACTED]");
}
function scrubTelemetryValue(value: unknown): unknown {
  if (typeof value === "string") return redactAlWaseetToken(value);
  if (Array.isArray(value)) return value.map(scrubTelemetryValue);
  if (!value || typeof value !== "object") return value;
  const copy: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    copy[key] = scrubTelemetryValue(nested);
  }
  return copy;
}

// Initialize Sentry before any Express setup so instrumentation is complete
Sentry.init({
  dsn: process.env.VITE_SENTRY_DSN,
  environment: process.env.NODE_ENV ?? "development",
  // 10% of transactions sampled — enough for production insight without volume cost
  tracesSampleRate: 0.1,
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb.message) breadcrumb.message = redactAlWaseetToken(breadcrumb.message);
    if (breadcrumb.data) breadcrumb.data = scrubTelemetryValue(breadcrumb.data) as typeof breadcrumb.data;
    return breadcrumb;
  },
  beforeSendSpan(span) {
    // Al-Waseet's public API requires the merchant token in the URL query string.
    // Outgoing HTTP/fetch auto-instrumentation can otherwise copy that secret into
    // span descriptions/attributes even though application logs never print it.
    const mutable = span as typeof span & { description?: string; data?: Record<string, unknown> };
    if (mutable.description) mutable.description = redactAlWaseetToken(mutable.description);
    if (mutable.data) mutable.data = scrubTelemetryValue(mutable.data) as Record<string, unknown>;
    return span;
  },
  beforeSend(event, hint) {
    const err = hint?.originalException;
    const msg = err instanceof Error ? err.message : String(err ?? "");
    // Suppress expected Neon idle-connection noise so it doesn't pollute Sentry
    if (msg.includes("terminating connection due to administrator command")) {
      return null;
    }
    // Never forward raw DB connection strings or secrets in extra context
    if (event.extra) {
      delete (event.extra as Record<string, unknown>)["DATABASE_URL"];
      event.extra = scrubTelemetryValue(event.extra) as typeof event.extra;
    }
    if (event.request?.url) event.request.url = redactAlWaseetToken(event.request.url);
    if (event.breadcrumbs) {
      event.breadcrumbs = event.breadcrumbs.map((breadcrumb) => ({
        ...breadcrumb,
        message: breadcrumb.message ? redactAlWaseetToken(breadcrumb.message) : breadcrumb.message,
        data: breadcrumb.data ? scrubTelemetryValue(breadcrumb.data) as typeof breadcrumb.data : breadcrumb.data,
      }));
    }
    return event;
  },
});
setErrorReporter(Sentry);

// NOTE: no dotenv here on purpose — env loading is owned by ./env.js (imported
// at the top of this file) which protects database targets from .env override.
import http from "http";
import express, { Request, Response, NextFunction } from "express";
import session from "express-session";
import helmet from "helmet";
import compression from "compression";
import { registerRoutes } from "./routes.js";
import { serveStatic } from "./static.js";
import { createSessionStore, buildSessionSecret } from "./session-config.js";
import { corsConfig, sanitizeBody, securityLogger, securityHeaders } from "./middleware/security.js";
import { localeMiddleware } from "./middleware/locale.js";
import { waylWebhookBodyParser } from "./middleware/wayl-webhook-body.js";
import { errorHandler } from "./middleware/error-handler.js";
import { verifyEmailConnection } from "./utils/email.js";
import { getDb } from "./db.js";
import { sql } from "drizzle-orm";
import { initializeScheduledJobs } from "./cron/scheduled-jobs.js";

// Global error handlers to prevent silent crashes
process.on('uncaughtException', (error) => {
  console.error('[FATAL] Uncaught Exception:', error);

  // Ignore Neon idle connection timeout errors which are thrown globally by the driver
  if (error instanceof Error && error.message.includes('terminating connection due to administrator command')) {
    console.warn('[WARN] Ignoring Neon WebSocket connection termination');
    return;
  }

  Sentry.captureException(error, { tags: { type: "uncaughtException" } });
  // Give time for Sentry flush + logs
  setTimeout(() => process.exit(1), 1000);
});

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled Rejection:', reason);
  Sentry.captureException(reason instanceof Error ? reason : new Error(String(reason)), {
    tags: { type: "unhandledRejection" },
  });
  // Don't exit immediately - just log
});

// Extend express Request type for rawBody
declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const app = express();
const httpServer = http.createServer(app);

// Initialize WebSocket Server
import { setupWebSocket } from "./ws-server.js";
setupWebSocket(httpServer);

// Trust proxy for Vercel/production deployments
// Required for secure cookies to work behind a reverse proxy
// Trust proxy for Vercel/production/dev tunnels
// Required for secure cookies to work behind a reverse proxy
app.set("trust proxy", 1);

// Performance: Gzip/Brotli compression for all responses
app.use(compression({
  level: 6,
  threshold: 1024, // Only compress responses > 1KB
  filter: (req, res) => {
    // Don't compress server-sent events
    if (req.headers['accept'] === 'text/event-stream') return false;
    return compression.filter(req, res);
  },
}));

// Security: Helmet for comprehensive HTTP security headers
app.use(helmet({
  contentSecurityPolicy: false, // Using custom CSP from securityHeaders middleware
  crossOriginEmbedderPolicy: false, // Allow embedding resources
  crossOriginResourcePolicy: { policy: "cross-origin" }, // Allow cross-origin resources
}));

// Security: Custom security headers with CSP
app.use(securityHeaders);

// Security: CORS configuration
app.use(corsConfig);

// Performance: Only apply body parsing, sanitization, and security logging to API routes
// Static file requests skip these entirely to avoid unnecessary overhead
const getRealRoute = (req: Request) => req.headers['x-invoke-path']?.toString() || req.originalUrl || req.path;

const apiOnly = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
  const realRoute = getRealRoute(req);
  // Exclude oauth from apiOnly because Vercel rewrites both to /api/index
  if (!realRoute.startsWith("/api") || realRoute.startsWith("/oauth")) return next();
  return fn(req, res, next);
};

app.use(waylWebhookBodyParser);

app.use(apiOnly(
  express.json({
    limit: '5mb',
    verify: (req: any, _res: any, buf: Buffer) => {
      req.rawBody = buf;
    },
  }),
));

app.use(apiOnly(express.urlencoded({ extended: true, limit: '5mb' })));

// OAuth 2.1 endpoints need their own body parsing (not under /api/)
const oauthOnly = (fn: any) => (req: Request, res: Response, next: NextFunction) => {
  const realRoute = getRealRoute(req);
  if (!realRoute.startsWith("/oauth")) return next();
  return fn(req, res, next);
};
app.use(oauthOnly(express.json({ limit: '1mb' })));
app.use(oauthOnly(express.urlencoded({ extended: false, limit: '1mb' })));

// Security: Request body sanitization (must be AFTER parsing)
app.use(apiOnly(sanitizeBody));
app.use(localeMiddleware);

// Security: Log suspicious activity
app.use(apiOnly(securityLogger));

// Health check endpoint - BEFORE session middleware
// This allows the hosting platform to verify the app is running without hitting the database
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    port: process.env.PORT || "5000",
    env: process.env.NODE_ENV || "development",
    dbConfigured: !!process.env.DATABASE_URL,
  });
});

// Database health check
app.get("/health/db", async (_req, res) => {
  try {
    const db = getDb();
    if (!db) {
      return res.status(503).json({ status: "error", message: "Database not configured" });
    }
    // Simple query to test connection with timeout
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Database timeout after 5s")), 5000)
    );
    const queryPromise = db.execute(sql`SELECT 1 as test`);
    await Promise.race([queryPromise, timeoutPromise]);
    res.status(200).json({ status: "ok", database: "connected" });
  } catch (error: any) {
    console.error("Database health check failed:", error.message);
    res.status(503).json({
      status: "error",
      message: process.env.NODE_ENV === "production" ? "Database health check failed" : error.message,
    });
  }
});

// Security: CSRF Protection (Strict Origin Validation) - API only
app.use(apiOnly((req: Request, res: Response, next: NextFunction) => {
  // Skip for non-state-changing methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const pathToCheck = req.headers['x-invoke-path']?.toString() || req.originalUrl || req.path;

  // Skip for MCP endpoint — uses Bearer token auth (OAuth JWT or static token), not cookies
  if (pathToCheck.startsWith("/api/mcp") || pathToCheck.startsWith("/mcp")) return next();

  // Skip for OAuth 2.1 endpoints — these are server-to-server calls (RFC 7591 DCR,
  // RFC 6749 token endpoint) that have no browser Origin header by design.
  // Security is enforced via PKCE + admin password on the consent screen.
  if (pathToCheck.startsWith("/oauth")) return next();

  // A2A Send Message is intentionally public and read-only. Agent-to-agent
  // callers are server-to-server and generally have no browser Origin/Referer.
  // Exempt only this exact endpoint; admin/order/payment mutations stay protected.
  const a2aRoute = pathToCheck.split("?", 1)[0];
  if (a2aRoute === "/api/a2a/message:send" || a2aRoute === "/api/a2a/message:send/") return next();

  // Wayl calls the webhook server-to-server and therefore does not carry the
  // browser Origin/Referer CSRF signal. Exempt only this exact callback path.
  // The webhook payload itself is never trusted as proof of payment: the payment
  // route fetches the provider context and matches order ID, amount and currency
  // before changing AQUAVO order/payment state.
  const csrfRouteCandidates = [
    req.headers['x-invoke-path']?.toString(),
    req.originalUrl,
    req.path,
  ].filter((value): value is string => Boolean(value)).map((value) => value.split("?", 1)[0]);
  if (csrfRouteCandidates.includes("/api/payments/wayl/webhook")) return next();

  const origin = req.headers.origin || req.headers.referer;

  // In production, enforce strict origin check
  if (process.env.NODE_ENV === 'production') {
    if (!origin) {
      // Log warning but maybe block? For now block to address "Missing CSRF Protection"
      log(`Blocked request with no Origin/Referer: ${req.method} ${req.path}`, 'security', 'warn');
      return res.status(403).json({ message: "Forbidden - Missing Origin/Referer" });
    }

    const host = req.headers.host;
    try {
      const originHost = new URL(origin).host;
      // Allow request if origin matches host (Same Origin)
      if (originHost !== host) {
        // Check allowlist for expected external origins (if any)
        // If not matched, block
        log(`Blocked CSRF attempt: Origin ${originHost} does not match Host ${host}`, 'security', 'warn');
        return res.status(403).json({ message: "Forbidden - Cross Origin Request Blocked" });
      }
    } catch (e) {
      return res.status(403).json({ message: "Forbidden - Invalid Origin" });
    }
  }

  next();
}));

// Session configuration
const sessionStore = createSessionStore(process.env.NODE_ENV, { enableCleanupTimer: true });

// Log session store type
if (process.env.NODE_ENV === "production" && process.env.DATABASE_URL) {
  console.log("Using PostgreSQL session store for persistence");
} else {
  console.log("Using in-memory session store (development mode)");
}

const sessionMiddleware = session({
  store: sessionStore,
  secret: buildSessionSecret(),
  resave: false,
  saveUninitialized: false,
  rolling: false, // Don't rewrite session cookie on every request
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    path: "/", // Explicit path for all routes
    sameSite: "lax", // "lax" is preferred for same-origin (frontend served by backend)
    secure: process.env.NODE_ENV === "production", // Only send over HTTPS in production
    httpOnly: true, // Cookie not accessible via JavaScript (security)
  },
});
// Only run session for API routes (static files don't need DB session lookup)
app.use(apiOnly(sessionMiddleware));

type LogLevel = "info" | "warn" | "error" | "debug";

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
  expose?: boolean;
}

export function log(message: string, source = "express", level: LogLevel = "info") {
  const formattedTime = new Date().toISOString();
  const logMessage = JSON.stringify({
    timestamp: formattedTime,
    level,
    source,
    message,
    env: process.env.NODE_ENV,
  });

  // In production, use structured logging
  if (process.env.NODE_ENV === "production") {
    switch (level) {
      case "error":
        console.error(String(logMessage).replace(/\n|\r/g, ""));
        break;
      case "warn":
        console.warn(String(logMessage).replace(/\n|\r/g, ""));
        break;
      default:
        console.log(String(logMessage).replace(/\n|\r/g, ""));
    }
  } else {
    // In development, use readable format
    const time = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    console.log(`${time} [${level.toUpperCase()}] [${source}] ${message}`);
  }
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json.bind(res);
  res.json = function (bodyJson: any) {
    capturedJsonResponse = bodyJson;
    return originalResJson(bodyJson);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        const keys =
          typeof capturedJsonResponse === "object" && capturedJsonResponse !== null
            ? Object.keys(capturedJsonResponse).slice(0, 5)
            : [];
        const totalKeys =
          typeof capturedJsonResponse === "object" && capturedJsonResponse !== null
            ? Object.keys(capturedJsonResponse).length
            : keys.length;
        logLine += ` :: bodyKeys=${keys.join(",") || "none"}${totalKeys > keys.length ? "+" : ""}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  // Sentry Express error handler must come BEFORE the custom error handler
  // so it can capture unhandled exceptions thrown inside route handlers
  Sentry.setupExpressErrorHandler(app);

  // Use professional error handler from middleware
  app.use(errorHandler);

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);

  // Verify Email Connection on Startup
  verifyEmailConnection().catch(err => console.error("Email verification error:", err));

  // Initialize Scheduled Jobs (Cron)
  if (process.env.DISABLE_SCHEDULED_JOBS === "true") {
    console.log("Scheduled jobs disabled by DISABLE_SCHEDULED_JOBS");
  } else {
    initializeScheduledJobs();
  }

  // Stable startup: a failure to bind the port must be reported clearly rather
  // than surfacing as an unhandled 'error' event that crashes the process with an
  // opaque stack. Playwright's global-setup waits on /health, so a clean, logged
  // bind failure lets the harness fail fast with a readable reason.
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[STARTUP] Port ${port} is already in use — refusing to start a second server on it.`);
    } else {
      console.error("[STARTUP] HTTP server error:", err);
    }
    process.exit(1);
  });

  httpServer.listen(port, "0.0.0.0", () => {
    log(`serving on port ${port}`);
  });

  // Stable shutdown: close the HTTP server on the signals Playwright / process
  // managers use to stop it, so the port is released deterministically between
  // E2E runs instead of lingering until an OS timeout.
  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log(`received ${signal}, shutting down`);
    const forceExit = setTimeout(() => process.exit(0), 5000);
    forceExit.unref?.();
    httpServer.close(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
  };
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => gracefulShutdown(signal));
  }
})();
