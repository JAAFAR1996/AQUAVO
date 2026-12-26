import type { Ref } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

export function ShrimpLauncher({ onOpen, pending = false, description, buttonRef }: {
    onOpen: () => void;
    pending?: boolean;
    description?: string;
    buttonRef?: Ref<HTMLButtonElement>;
}) {
    const { t } = useTranslation("nav");
    const label = t("askShrimp");
    return (
        <Button
            ref={buttonRef}
            type="button"
            aria-haspopup="dialog"
            data-testid="shrimp-launcher"
            className="aq-shrimp-launcher fixed left-3 z-[45] h-11 w-11 gap-2 rounded-full p-0 shadow-lg md:left-6 md:h-12 md:w-auto md:px-4 print:hidden"
            aria-label={description ? `${label} — ${description}` : label}
            aria-busy={pending || undefined}
            disabled={pending}
            onClick={onOpen}
        >
            {pending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <MessageCircle className="size-5" aria-hidden="true" />}
            {/* Icon only on phones: the full label covered product photos. Its name stays in aria-label. */}
            <span className="hidden md:inline">{label}</span>
        </Button>
    );
}
