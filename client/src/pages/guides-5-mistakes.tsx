import { Download, ExternalLink } from "lucide-react";
import { documentDir } from "@/i18n/document-locale";
import { useTranslation } from "react-i18next";

const PDF_URL = "/assets/guides/aquavo-guide-5-mistakes.pdf";

const pages = [
  "/assets/guides/5-mistakes/page-01.jpg",
  "/assets/guides/5-mistakes/page-02.jpg",
  "/assets/guides/5-mistakes/page-03.jpg",
  "/assets/guides/5-mistakes/page-04.jpg",
  "/assets/guides/5-mistakes/page-05.jpg",
  "/assets/guides/5-mistakes/page-06.jpg",
  "/assets/guides/5-mistakes/page-07.jpg",
  "/assets/guides/5-mistakes/page-08.jpg",
  "/assets/guides/5-mistakes/page-09.jpg",
];

export default function Guide5Mistakes() {
  const { t } = useTranslation("guides");
  return (
    <div className="min-h-screen bg-card dark:bg-[#0B1E28] text-foreground dark:text-white" dir={documentDir()}>
      {/* Sticky top bar */}
      <header
        style={{ backdropFilter: "blur(8px)" }}
        className="sticky top-0 z-50 h-16 bg-card dark:bg-[#0B1E28]/96 border-b border-primary/35 flex items-center justify-between px-4"
      >
        <a href="/" className="text-primary font-bold tracking-[4px] text-lg">
          AQUAVO
        </a>

        <div className="flex items-center gap-2">
          <a
            href={PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[#E8EDF2] border border-primary/45 hover:bg-[#0B93A6]/10 text-xs sm:text-sm h-9 px-3 rounded-full font-bold transition-colors"
          >
            <span className="hidden sm:inline">{t("guides-5-mistakes.s1")}</span>
            <ExternalLink className="w-4 h-4" />
          </a>

          <a
            href={PDF_URL}
            download="aquavo-guide-5-mistakes.pdf"
            className="flex items-center gap-1.5 bg-primary text-foreground hover:bg-[#0B93A6]/85 text-xs sm:text-sm h-9 px-3 sm:px-4 rounded-full font-bold transition-colors"
          >
            <span>{t("guides-5-mistakes.s2")}</span>
            <Download className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Page images */}
      <main className="w-full max-w-[720px] mx-auto px-2.5 py-4 pb-12">
        {pages.map((src, index) => (
          <img
            key={src}
            src={src}
            alt={t("guides-5-mistakes.s3", { v0: index + 1 })}
            loading={index === 0 ? "eager" : "lazy"}
            decoding="async"
            width={720}
            height={1018}
            className="block w-full h-auto mb-4 last:mb-0 rounded-xl shadow-[0_18px_50px_rgba(0,0,0,0.45)] bg-card dark:bg-[#0B1E28]"
          />
        ))}
      </main>
    </div>
  );
}
