import { CircleHelp, Camera, Coins, PackageCheck, Star, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatIQD } from "@/lib/utils";
import { useWalletRewards } from "@/hooks/use-loyalty";

/** Drawn only while the window is open, so a checkout nobody asks about never requests the amounts. */
function WalletHelpBody() {
    const { t } = useTranslation("account");
    const { data: rewards } = useWalletRewards();

    const sources = [
        { icon: Coins, title: t("wallet-help.change"), text: t("wallet-help.changeText"), amount: null },
        ...(rewards ? [
            { icon: PackageCheck, title: t("wallet-help.order"), text: t("wallet-help.orderText"), amount: rewards.orderPercent > 0 ? `${rewards.orderPercent}%` : "" },
            { icon: Star, title: t("wallet-help.review"), text: t("wallet-help.reviewText", { count: rewards.reviewMinLength, max: rewards.reviewsPerMonth }), amount: rewards.review > 0 ? formatIQD(rewards.review) : "" },
            { icon: Camera, title: t("wallet-help.photo"), text: t("wallet-help.photoText"), amount: rewards.review > 0 && rewards.reviewPhoto > 0 ? `+${formatIQD(rewards.reviewPhoto)}` : "" },
            { icon: Users, title: t("wallet-help.friend"), text: t("wallet-help.friendText", { friend: formatIQD(rewards.friend), min: formatIQD(rewards.referralMinOrder) }), amount: rewards.referrer > 0 ? formatIQD(rewards.referrer) : "" },
        ] : []),
    ].filter((source) => source.amount !== "");

    return (
        <>
            <h3 className="text-sm font-bold">{t("wallet-help.sources")}</h3>
            <ul className="!m-0 list-none space-y-3 !p-0">
                {sources.map(({ icon: Icon, title, text, amount }) => (
                    <li key={title} className="flex items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <div className="min-w-0 flex-1">
                            <p className="flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{title}</span>{amount && <span className="shrink-0 text-primary">{amount}</span>}</p>
                            <p className="text-xs leading-5 text-muted-foreground">{text}</p>
                        </div>
                    </li>
                ))}
            </ul>
            <h3 className="text-sm font-bold">{t("wallet-help.use")}</h3>
            <ul className="list-disc space-y-1 ps-5 text-xs leading-5 text-muted-foreground">
                <li>{t("wallet-help.use1")}</li>
                {rewards && <li>{t("wallet-help.useRule", { min: formatIQD(rewards.walletMinOrder), max: formatIQD(rewards.walletMaxPerOrder) })}</li>}
                <li>{t("wallet-help.use2")}</li>
                <li>{t("wallet-help.use3")}</li>
                <li>{t("wallet-help.use4")}</li>
            </ul>
        </>
    );
}

/** The question mark beside the wallet: where the money comes from, when it arrives and how it is spent. */
export function WalletHelp({ className = "" }: { className?: string }) {
    const { t } = useTranslation("account");

    return (
        <Dialog>
            <DialogTrigger asChild>
                <button type="button" data-track="wallet_help" aria-label={t("wallet-help.open")}
                    className={`relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 ${className}`}>
                    <CircleHelp className="h-5 w-5" aria-hidden="true" />
                </button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
                <DialogHeader className="pe-0 ps-0 text-start">
                    <DialogTitle className="pe-12 ps-12 text-center leading-8">{t("wallet-help.title")}</DialogTitle>
                    <DialogDescription className="pt-3 text-start text-sm leading-6">{t("wallet-help.intro")}</DialogDescription>
                </DialogHeader>
                <WalletHelpBody />
            </DialogContent>
        </Dialog>
    );
}
