/**
 * The order number as it is stored, from whatever a customer typed or pasted.
 *
 * Numbers look like FH-261227-DB5247F7. A phone keyboard gives small letters,
 * Arabic digits, spaces or no dashes, and the exact lookup answered every one of
 * those with "order not found". The suffix is hexadecimal, so a letter O can only
 * be a zero and an I or L can only be a one.
 */
export function normalizeOrderNumber(value: string): string {
  const cleaned = value
    .normalize("NFKC")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[\u2010-\u2015\u2212\u0640_]/g, "-")
    .trim();
  const compact = cleaned.replace(/[\s#-]/g, "").toUpperCase().replace(/^FH/, "")
    .replace(/O/g, "0").replace(/[IL]/g, "1");
  const parts = /^(\d{6})([0-9A-F]{8})$/.exec(compact);
  if (parts) return `FH-${parts[1]}-${parts[2]}`;
  // Older numbers end differently (FH-260512-0001) but are capitals too.
  return /^fh-/i.test(cleaned) ? cleaned.toUpperCase() : cleaned;
}

/** Where a customer follows this order; the empty search only when there is no number. */
export function orderTrackingPath(orderNumber: string | null | undefined): string {
  const number = orderNumber?.trim();
  return number ? `/order-tracking/${encodeURIComponent(number)}` : "/order-tracking";
}
