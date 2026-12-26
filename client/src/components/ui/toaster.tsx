import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"
import { useEffect } from "react"
import { useTranslation } from "react-i18next";
import { phTrackCartMessage } from "@/lib/posthog"

export function Toaster() {
  const { t, i18n } = useTranslation("common");
  const { toasts, dismiss } = useToast()

  const cartToastId = toasts.find((item) => !item.action && (item.cartAction || item.swipeCart) && item.open !== false)?.id
  useEffect(() => {
    if (!cartToastId) return
    // On phones the cart bar replaces this message (see .aq-cart-bar in index.css).
    const timer = window.setTimeout(() => {
      const replaced = document.querySelector(".aq-cart-bar") && window.matchMedia?.("(max-width: 767px)").matches
      // Closed, not only hidden: going straight to checkout removes the bar, and the message would come back
      // on top of the "review order" button.
      if (replaced) dismiss(cartToastId)
      else phTrackCartMessage("shown")
    }, 100)
    return () => window.clearTimeout(timer)
  }, [cartToastId])

  const openCart = (toastId: string) => {
    phTrackCartMessage("view_cart")
    dismiss(toastId)
    const cartTrigger = document.querySelector<HTMLElement>("[data-aqv-cart-target]")
    if (cartTrigger) {
      cartTrigger.click()
      return
    }
    window.location.assign("/?open-cart=1")
  }

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, cartAction, swipeCart, ...props }) => (
        <Toast
          key={id}
          {...props}
          dir={i18n.dir()}
          data-testid="notification-toast"
          data-cart-toast={!action && (cartAction || swipeCart) ? "" : undefined}
          duration={!action && (cartAction || swipeCart) ? 10000 : props.duration}
          className="flex-wrap gap-3 space-x-0 p-4 pe-12"
        >
          <div className="grid min-w-0 flex-1 basis-full gap-1 break-words">
            {title && <ToastTitle>{title}</ToastTitle>}
            {description && <ToastDescription>{description}</ToastDescription>}
          </div>
          {action}
          {!action && (cartAction || swipeCart) ? (
            <ToastAction
              altText={t("toaster.s1")}
              className="min-h-11 whitespace-normal border-primary/40 text-primary hover:bg-primary/10"
              onClick={() => openCart(id)}
            >
              {t("toaster.s1")}
            </ToastAction>
          ) : null}
          <ToastClose
            onClick={() => { if (id === cartToastId) phTrackCartMessage("closed") }}
            aria-label={t("toaster.close")}
            className="start-auto end-1 top-1 flex h-11 w-11 items-center justify-center opacity-100"
          />
        </Toast>
      ))}
      <ToastViewport />
    </ToastProvider>
  )
}
