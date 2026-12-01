export function passwordRecoveryError(error: unknown): Error & { statusCode?: number } {
  // Database/provider errors can contain credentials in their message, cause,
  // or bound parameters. Forward a new error so downstream logging and error
  // reporting cannot recover that context. Retain the existing retry behavior.
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  const coldStart = ["high traffic", "try again in a minute", "starting up"]
    .some((phrase) => message.includes(phrase));
  const safeError: Error & { statusCode?: number } = new Error(
    coldStart ? "Password recovery database starting up" : "Password recovery unavailable",
  );
  if (error && typeof error === "object" && "statusCode" in error) {
    const statusCode = error.statusCode;
    if (typeof statusCode === "number" && Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599) {
      safeError.statusCode = statusCode;
    }
  }
  return safeError;
}
