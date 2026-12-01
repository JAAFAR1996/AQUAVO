import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordReset } from "../reset-password";
import copy from "../../locales/ar/account.json";

const reset = copy["reset-password"];
const token = "a1".repeat(32);
const password = "synthetic passphrase 2026";

beforeEach(() => { window.history.replaceState(null, "", "/reset-password"); });

async function fillPasswords(first = password, second = password) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(reset.newPassword), first);
  await user.type(screen.getByLabelText(reset.confirmPassword), second);
  return user;
}

describe("standalone password reset", () => {
  it("offers a new link instead of a submit form without a usable token", () => {
    render(<PasswordReset initialToken={null} />);
    expect(screen.getByRole("alert")).toHaveTextContent(reset.invalidLink);
    expect(screen.getByRole("link", { name: reset.requestNewLink })).toHaveAttribute("href", "/forgot-password");
    expect(screen.queryByLabelText(reset.newPassword)).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks weak and mismatched passwords without making a request", async () => {
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords("short", "short");
    await user.click(screen.getByRole("button", { name: reset.submit }));
    expect(screen.getByRole("alert")).toHaveTextContent(copy.register.s2);
    expect(screen.getByLabelText(reset.newPassword)).toHaveFocus();
    await user.clear(screen.getByLabelText(reset.newPassword));
    await user.type(screen.getByLabelText(reset.newPassword), password);
    await user.click(screen.getByRole("button", { name: reset.submit }));
    expect(screen.getByRole("alert")).toHaveTextContent(copy.register.s1);
    expect(screen.getByLabelText(reset.confirmPassword)).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("submits the existing API contract with CSRF and clears the form only after success", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: "Password reset successful" }), { status: 200 }));
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords();
    await user.click(screen.getByRole("button", { name: reset.submit }));
    await screen.findByRole("heading", { name: reset.successTitle });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/auth/reset-password");
    expect(request).toMatchObject({ method: "POST", credentials: "include", referrerPolicy: "no-referrer" });
    expect(new Headers(request?.headers).get("X-CSRF-Token")).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.parse(String(request?.body))).toEqual({ token, newPassword: password });
    expect(screen.queryByLabelText(reset.newPassword)).not.toBeInTheDocument();
    expect(document.documentElement.innerHTML).not.toContain(token);
    expect(JSON.stringify(localStorage)).not.toContain(token);
    expect(JSON.stringify(sessionStorage)).not.toContain(token);
    expect(screen.getByRole("link", { name: copy["forgot-password"].s11 })).toHaveAttribute("href", "/login");
  });

  it("treats an expired or used token as invalid without displaying the server message", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: `Invalid secret ${token}` }), { status: 400 }));
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords();
    await user.click(screen.getByRole("button", { name: reset.submit }));
    await screen.findByRole("link", { name: reset.requestNewLink });
    expect(screen.getByRole("alert")).toHaveTextContent(reset.invalidLink);
    expect(screen.queryByLabelText(reset.newPassword)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(token);
  });

  it.each([403, 429, 503])("keeps the form retryable after HTTP %s and redacts raw server errors", async (status) => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: `Private ${token} ${password}` }), { status }));
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords();
    await user.click(screen.getByRole("button", { name: reset.submit }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(status === 429 ? reset.rateLimit : reset.failure));
    expect(screen.getByRole("button", { name: reset.submit })).toBeEnabled();
    expect(screen.getByLabelText(reset.newPassword)).toHaveValue(password);
    expect(document.body).not.toHaveTextContent(token);
    expect(screen.queryByRole("heading", { name: reset.successTitle })).not.toBeInTheDocument();
  });

  it("keeps the form retryable after a network failure", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error(`Transport ${token} ${password}`));
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords();
    await user.click(screen.getByRole("button", { name: reset.submit }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(reset.failure));
    expect(screen.getByRole("button", { name: reset.submit })).toBeEnabled();
    expect(document.body).not.toHaveTextContent(token);
  });

  it("does not claim success for an HTML fallback", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("<html>fallback</html>", { status: 200 }));
    render(<PasswordReset initialToken={token} />);
    const user = await fillPasswords();
    await user.click(screen.getByRole("button", { name: reset.submit }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(reset.failure));
    expect(screen.queryByRole("heading", { name: reset.successTitle })).not.toBeInTheDocument();
  });

  it("allows only one in-flight reset request", async () => {
    let finish: (response: Response) => void = () => {};
    vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { container } = render(<PasswordReset initialToken={token} />);
    await fillPasswords();
    fireEvent.submit(container.querySelector("form")!);
    fireEvent.submit(container.querySelector("form")!);
    expect(fetch).toHaveBeenCalledTimes(1);
    finish(new Response(JSON.stringify({ message: "Password reset successful" }), { status: 200 }));
    await screen.findByRole("heading", { name: reset.successTitle });
  });
});
