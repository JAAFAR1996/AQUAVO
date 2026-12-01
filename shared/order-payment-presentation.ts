/**
 * Payment wording is separate from the order total and fulfillment status.
 * A selected method (or a delivered order) is never proof of payment.
 * This helper only presents recorded evidence; it does not change accounting.
 */
export interface OrderPaymentEvidence {
  status?: string | null;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paymentRecordStatus?: string | null;
  codReceived?: boolean | null;
}

export type OrderPaymentMethod = "wayl" | "alqaseh" | "cod" | "online" | "unknown";
export type OrderPaymentState =
  | "online_pending"
  | "online_confirmed"
  | "cash_received"
  | "cash_unconfirmed"
  | "confirmed"
  | "unconfirmed"
  | "failed"
  | "expired"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "review";

const normalize = (value: string | null | undefined): string => (value ?? "").trim().toLowerCase();
const isConfirmed = (value: string): boolean => value === "paid" || value === "completed";
const unsuccessful = new Set(["failed", "expired", "cancelled", "canceled"]);

export function getOrderPaymentPresentation(order: OrderPaymentEvidence): {
  method: OrderPaymentMethod;
  state: OrderPaymentState;
} {
  const orderStatus = normalize(order.status);
  const orderPaymentStatus = normalize(order.paymentStatus);
  const recordStatus = normalize(order.paymentRecordStatus);
  const rawMethod = normalize(order.paymentMethod);
  const managedPayment = orderStatus === "pending_payment" || orderStatus === "payment_review";
  const methodConflict = managedPayment && (rawMethod === "cod" || rawMethod === "cash_on_delivery");
  const method: OrderPaymentMethod = methodConflict ? "unknown" : rawMethod === "wayl" || rawMethod === "alqaseh"
    ? rawMethod
    : rawMethod === "cod" || rawMethod === "cash_on_delivery"
      ? "cod"
      : !rawMethod && (orderStatus === "pending_payment" || orderStatus === "payment_review")
        ? "online"
        : "unknown";
  const online = method === "wayl" || method === "alqaseh" || method === "online";
  const statuses = [orderPaymentStatus, recordStatus];
  const present = (state: OrderPaymentState) => ({ method, state });

  // Adverse payment evidence always wins over an older successful flag.
  if (statuses.some((status) => ["chargeback", "charged_back", "disputed"].includes(status))) return present("disputed");
  if (statuses.includes("refunded")) return present("refunded");
  if (statuses.some((status) => status === "partially_refunded" || status === "partial_refund")) return present("partially_refunded");

  const orderConfirmed = isConfirmed(orderPaymentStatus);
  const recordConfirmed = isConfirmed(recordStatus);
  const hasConfirmation = orderConfirmed || recordConfirmed || order.codReceived === true;
  const conflict =
    methodConflict ||
    (hasConfirmation && statuses.some((status) => unsuccessful.has(status))) ||
    (orderStatus === "pending_payment" && hasConfirmation) ||
    (online && order.codReceived === true) ||
    (orderConfirmed && recordStatus !== "" && !recordConfirmed) ||
    (recordConfirmed && !orderConfirmed);
  if (conflict) return present("review");

  if (orderConfirmed) {
    if (online) return present("online_confirmed");
    if (method !== "cod") return present("confirmed");
  }
  if (order.codReceived === true) return present("cash_received");
  if (statuses.includes("failed")) return present("failed");
  if (statuses.includes("expired")) return present("expired");
  if (statuses.some((status) => status === "cancelled" || status === "canceled")) return present("cancelled");
  if (orderStatus === "cancelled") return present("cancelled");
  if (orderStatus === "payment_review") return present("review");
  if (online) return present("online_pending");
  if (method === "cod") return present("cash_unconfirmed");
  return present("unconfirmed");
}
