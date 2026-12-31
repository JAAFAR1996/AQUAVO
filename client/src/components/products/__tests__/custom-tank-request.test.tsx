import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CustomTankRequest, isGlassTankProduct, parseTankSide } from "../custom-tank-request";

vi.mock("@/lib/posthog", () => ({ phTrackWhatsAppClick: vi.fn() }));

const messageOf = (link: HTMLElement) =>
  decodeURIComponent(new URL((link as HTMLAnchorElement).href).searchParams.get("text") ?? "").replace(/[\u2066-\u2069]/g, "");

describe("isGlassTankProduct", () => {
  const sized = (label: string) => [{ id: "a", label }] as never;
  it.each(["50×27×30 سم — 5 ملم — ~40.5 لتر", "50×27×30 cm — 5 mm — ~40.5 L", "50×27×30 سم — 5 ملم — ~40.5 لیتر"])(
    "accepts a tank sold by size in every language: %s", (label) => {
      expect(isGlassTankProduct({ category: "أحواض", variants: sized(label) })).toBe(true);
    });
  it("rejects tank accessories, tanks without sizes and other categories", () => {
    expect(isGlassTankProduct({ category: "أحواض", variants: sized("60×30 سم") })).toBe(false);
    expect(isGlassTankProduct({ category: "أحواض", variants: sized("For 6 mm glass") })).toBe(false);
    expect(isGlassTankProduct({ category: "أحواض", variants: null })).toBe(false);
    expect(isGlassTankProduct({ category: "الفلترة والتنقية", variants: sized("50×27×30 سم") })).toBe(false);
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
