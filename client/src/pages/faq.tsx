import { Banknote, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "wouter";

import { type FaqGroup } from "@shared/faq-content";
import { FAQ_GROUPS_BY_LOCALE } from "@shared/faq-content-locales";
import { useLocale } from "@/i18n/locale-context";
import { BreadcrumbSchema, FAQSchema, MetaTags } from "@/components/seo/meta-tags";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useTranslation } from "react-i18next";

// The questions themselves live in shared/faq-content.ts so the prerendered
// /faq a crawler sees and the /faq a customer sees are the same FAQ. Icons are
// presentation and stay here: a server module must not import lucide-react.
const GROUP_ICONS: Record<FaqGroup["id"], LucideIcon> = {
  delivery: Truck,
  products: PackageCheck,
  receiving: ShieldCheck,
  payment: Banknote,
};

export default function FAQ() {
  const { t } = useTranslation("pages");
  const { locale, dir } = useLocale();
  const groups = FAQ_GROUPS_BY_LOCALE[locale];
  const questions = groups.flatMap((group) => group.items).map(({ question, answer }) => ({ question, answer }));
  return (
    <div className="flex-1 bg-background text-foreground" data-testid="faq-page" dir={dir}>
      <MetaTags title={t("faq.s1")} description={t("faq.s2")} />
      <FAQSchema questions={questions} />
      <BreadcrumbSchema items={[{ name: t("faq.s3"), url: "https://www.aquavoiq.com" }, { name: t("faq.s1"), url: "https://www.aquavoiq.com/faq" }]} />      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-20 pt-28 sm:px-6 sm:pt-32">
        <header className="max-w-3xl">
          <p className="text-sm font-bold text-primary">{t("faq.s4")}</p>
          <h1 className="mt-3 text-4xl font-bold" data-testid="text-page-title">{t("faq.s5")}</h1>
          <p className="mt-5 text-lg leading-8 text-muted-foreground">{t("faq.s6")}</p>
        </header>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {groups.map(({ id, title, items }) => {
            const Icon = GROUP_ICONS[id];
            return (
              <section key={id} className="rounded-2xl border border-border bg-card/55 p-5">
                <h2 className="flex items-center gap-3 text-xl font-bold"><Icon className="h-5 w-5 text-primary" aria-hidden="true" />{title}</h2>
                <Accordion type="single" collapsible className="mt-4">
                  {items.map((item) => (
                    <AccordionItem key={item.question} value={item.question}>
                      <AccordionTrigger className="text-start">{item.question}</AccordionTrigger>
                      <AccordionContent className="leading-7 text-muted-foreground">{item.answer}</AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </section>
            );
          })}
        </div>
        <div className="mt-8 rounded-2xl border border-primary/20 bg-primary/5 p-5 text-sm">{t("faq.s7")} <Link href="/contact" className="font-bold text-primary hover:underline">{t("faq.s8")}</Link></div>
      </main>    </div>
  );
}
