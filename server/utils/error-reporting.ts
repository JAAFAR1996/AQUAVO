import type * as SentryModule from "@sentry/node";

/**
 * The error-reporting library, only where it has actually been started.
 *
 * `server/index.ts` starts it on a long-lived host and hands it over here. The Vercel entry never
 * starts it, so its calls did nothing there, yet importing it was more than a third of all the files
 * the server had to read before it could answer the visitor who woke it.
 */
let sentry: typeof SentryModule | null = null;

export function setErrorReporter(module: typeof SentryModule): void {
  sentry = module;
}

export function tagFlow(flow: string): void {
  sentry?.setTag("flow", flow);
}

export function reportSecurityEvent(message: string, securityEvent: string): void {
  sentry?.captureMessage(message, { level: "warning", tags: { security_event: securityEvent } });
}
