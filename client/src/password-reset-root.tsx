import { createRoot } from "react-dom/client";
import { PasswordReset } from "./pages/reset-password";

/** Account recovery never mounts storefront analytics, presence or error telemetry. */
export function mountPasswordReset(container: HTMLElement, token: string | null) {
  document.getElementById("seo-root")?.remove();
  container.setAttribute("data-aq-client-ready", "true");
  const root = createRoot(container);
  root.render(<PasswordReset initialToken={token} />);
  return root;
}
