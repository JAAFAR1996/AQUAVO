import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AiLearningsPanel } from "../ai-learnings-panel";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

it("requires a saved rule before approval and leaves a failed edit retryable", async () => {
  const entry = {
    id: 7, type: "negative_feedback", userMessage: "شلون أنظف الحوض؟", aiResponse: "الجواب",
    rule: "", severity: "medium", applied: false, createdAt: "2026-12-05T00:00:00Z",
  };
  let failOnce = true;
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/stats")) return Response.json({ success: true, data: { total: 1, applied: 0, pending: 1, negativeFeedback: 1 } });
    if (init?.method === "PATCH") {
      if (failOnce) {
        failOnce = false;
        return new Response(null, { status: 503 });
      }
      Object.assign(entry, JSON.parse(String(init.body)));
      return Response.json({ success: true, data: entry });
    }
    return Response.json({ success: true, data: [entry], pagination: { pages: 1 } });
  });
  vi.stubGlobal("fetch", request);
  const user = userEvent.setup();
  render(<AiLearningsPanel />);
  expect(await screen.findByRole("switch")).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "تعديل القاعدة" }));
  const save = screen.getByRole("button", { name: "حفظ القاعدة" });
  expect(save).toBeDisabled();
  await user.type(screen.getByRole("textbox"), "جاوب مباشرة بخطوات واضحة");
  await user.click(save);
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" }));
  expect(save).toBeEnabled();
  await user.click(save);
  const toggle = await screen.findByRole("switch");
  expect(toggle).toBeEnabled();
  expect(toggle).not.toBeChecked();
  await user.click(toggle);
  expect(await screen.findByRole("switch")).toBeChecked();
});
