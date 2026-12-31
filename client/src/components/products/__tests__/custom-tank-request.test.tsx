import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CustomTankRequest, isGlassTankProduct, parseTankSide } from "../custom-tank-request";

vi.mock("@/lib/posthog", () => ({ phTrackWhatsAppClick: vi.fn() }));

const messageOf = (link: HTMLElement) =>
  decodeURIComponent(new URL((link as HTMLAnchorElement).href).searchParams.get("text") ?? "").replace(/[\u2066-\u2069]/g, "");

describe("isGlassTankProduct", () => {
  const variants = [{ id: "a", label: "50×27×30 سم — 5 ملم" }] as never;
  it("accepts a tank sold by size", () => {
    expect(isGlassTankProduct({ name: "حوض زجاج فائق الصفاء بدون إطار | 6 مقاسات", category: "أحواض", variants })).toBe(true);
  });
  it("rejects tank accessories and other categories", () => {
    expect(isGlassTankProduct({ name: "قاعدة حماية جوة الحوض | سوداء 6 ملم", category: "أحواض", variants })).toBe(false);
    expect(isGlassTankProduct({ name: "حوض زجاج", category: "الفلترة والتنقية", variants })).toBe(false);
    expect(isGlassTankProduct({ name: "حوض بانوراما", category: "أحواض", variants: null })).toBe(false);
  });
});

describe("parseTankSide", () => {
  it.each([["80", 80], ["٨٠", 80], [" 120 ", 120], ["9", null], ["301", null], ["", null], ["8a", null], ["25.5", null]])("%s -> %s", (input, expected) => {
    expect(parseTankSide(input as string)).toBe(expected);
  });
});

describe("CustomTankRequest", () => {
  it("still opens WhatsApp when the customer has not chosen a size", () => {
    render(<CustomTankRequest productId="p" productName="حوض" />);
    expect(messageOf(screen.getByRole("link"))).toContain("أريد حوض تفصال");
  });

  it("puts the exact size in the message, in length×width×height order, and never a price", () => {
    render(<CustomTankRequest productId="p" productName="حوض" />);
    const [length, width, height] = screen.getAllByRole("textbox");
    fireEvent.change(length, { target: { value: "٨٠" } });
    fireEvent.change(width, { target: { value: "25" } });
    expect(messageOf(screen.getByRole("link"))).not.toContain("80×25");
    fireEvent.change(height, { target: { value: "25" } });
    const message = messageOf(screen.getByRole("link"));
    expect(message).toContain("80×25×25");
    expect(message).not.toMatch(/دينار|IQD/);
    expect(screen.getByText(/50 لتر/)).toBeInTheDocument();
  });
});
