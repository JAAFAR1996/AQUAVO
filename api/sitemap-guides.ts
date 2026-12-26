import type { VercelRequest, VercelResponse } from "@vercel/node";
import { canonicalGuidePaths } from "./_canonical-guides.js";
import { AQUAVO_SEO_RELEASE_LASTMOD } from "../shared/seo-contract.js";
import { guideExistsIn } from "../shared/guide-search-meta.js";
import { ALL_LOCALES, XHTML_NS, localizedUrlEntries } from "./_sitemap-i18n.js";

export default function handler(_req: VercelRequest, res: VercelResponse): void {
  const entries = canonicalGuidePaths()
    .map((path) =>
      localizedUrlEntries(
        path,
        ALL_LOCALES.filter((locale) => guideExistsIn(path, locale)),
        `<lastmod>${AQUAVO_SEO_RELEASE_LASTMOD}</lastmod>`,
      ),
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ${XHTML_NS}>
${entries}
</urlset>`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
}
