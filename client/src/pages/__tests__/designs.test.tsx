import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { cleanPicks, DESIGN_SHAPES, MAX_PICKS, MORE_STEP, PICKED_PER_SHAPE } from "@/data/tank-designs";
import { isNoindexPath } from "@shared/seo-contract";
import DesignsPage from "../designs";

function open(url: string) {
  window.history.replaceState(null, "", url);
  return render(<DesignsPage />);
}

const pickButtons = () => screen.getAllByRole("button").filter((button) => button.hasAttribute("aria-pressed"));
const sentMessage = () => {
  const link = within(screen.getByRole("dialog")).getByRole("link");
  return new URL(link.getAttribute("href") ?? "").searchParams.get("text") ?? "";
};

beforeEach(() => {
  window.localStorage.clear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe("/designs", () => {
  it("has a picture on disk for every design and shape", () => {
    const files = DESIGN_SHAPES.flatMap((shape) => [
      `cover-${shape.key}`,
      ...shape.designs.flatMap((design) => design.picked ? [design.id, `${design.id}-560`] : [design.id]),
    ]);
    const missing = files.filter((name) => !existsSync(resolve("client/public/images/designs", `${name}.webp`)));
    expect(missing).toEqual([]);
  });

  it("starts with the six shapes and no bar", () => {
    open("/designs");
    for (const shape of DESIGN_SHAPES) expect(document.querySelector(`a[href="#${shape.key}"]`)).not.toBeNull();
    expect(screen.queryByText("كمل")).toBeNull();
  });

  it("lists every design once, with a usable size", () => {
    const all = DESIGN_SHAPES.flatMap((shape) => shape.designs);
    expect(new Set(all.map((design) => design.id)).size).toBe(all.length);
    expect(all.filter((design) => !/^[bg]\d+$/.test(design.id) || !(design.width >= 300 && design.height >= 150))).toEqual([]);
  });

  it("opens six first, then the rest in steps until the end", () => {
    open("/designs#tunnel");
    const total = DESIGN_SHAPES.find((shape) => shape.key === "tunnel")?.designs.length ?? 0;
    expect(pickButtons()).toHaveLength(PICKED_PER_SHAPE);
    fireEvent.click(screen.getByText("شوف بعد"));
    expect(pickButtons()).toHaveLength(PICKED_PER_SHAPE + MORE_STEP);
    while (screen.queryByText("شوف بعد")) fireEvent.click(screen.getByText("شوف بعد"));
    expect(pickButtons()).toHaveLength(total);
  });

  it("filters by type without losing the choice", () => {
    open("/designs#lean");
    fireEvent.click(pickButtons()[0]);
    fireEvent.click(screen.getByLabelText("أخضر"));
    const green = new Set(DESIGN_SHAPES[0].designs.filter((design) => design.green).map((design) => design.id));
    const shown = pickButtons().map((button) => (button.getAttribute("data-track") ?? "").replace("designs_pick_", ""));
    expect(shown).toHaveLength(PICKED_PER_SHAPE);
    expect(shown.every((id) => [...green].some((known) => known === id))).toBe(true);
    expect(screen.getByText("كمل")).toBeInTheDocument();
  });

  it("enlarges a design from the rest and picks it there", () => {
    open("/designs#tunnel");
    fireEvent.click(screen.getByText("شوف بعد"));
    fireEvent.click(screen.getAllByRole("button", { name: /^كبر صورة/ })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "اللي بعده" }));
    fireEvent.click(within(dialog).getByText("أختار هذا"));
    expect(within(dialog).getByText("مختار")).toBeInTheDocument();
  });

  it("stops at three picks and says why", () => {
    open("/designs#path");
    for (const button of pickButtons().slice(0, 4)) fireEvent.click(button);
    expect(pickButtons().filter((button) => button.getAttribute("aria-pressed") === "true")).toHaveLength(MAX_PICKS);
    expect(screen.getAllByRole("status").some((node) => node.textContent?.includes("شيل واحد"))).toBe(true);
  });

  it("keeps the choice when moving to another shape", () => {
    open("/designs#path");
    fireEvent.click(pickButtons()[0]);
    act(() => {
      window.location.hash = "#arch";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    fireEvent.click(pickButtons()[1]);
    fireEvent.click(screen.getByText("كمل"));
    fireEvent.click(screen.getByLabelText("90 سم"));
    const text = sentMessage();
    expect(text).toContain("غابة 165");
    expect(text).toContain("بونساي 50");
    expect(text).toContain("طول حوضي: 90 سم");
    expect(text).toContain("/designs?p=g165-b50");
  });

  it("reopens the choice a link carries and ignores anything it does not know", () => {
    open("/designs?p=g165-nope-g165-b50-b9-b97");
    expect(within(screen.getByRole("dialog")).getAllByRole("listitem")).toHaveLength(MAX_PICKS);
    expect(cleanPicks(["<script>", 5, null, "b50"])).toEqual(["b50"]);
  });

  it("survives damaged saved data", () => {
    window.localStorage.setItem("aquavo_designs", "{broken");
    open("/designs");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("اختار شكل حوضك");
  });

  it("stays out of search results", () => {
    expect(isNoindexPath("/designs")).toBe(true);
  });
});
