# Translation validation (2026-12-27T12:11:49.841Z)

## UI bundles

| locale | present / total | errors | warnings |
|---|---|---|---|
| en | 6518 / 6518 | 0 | 0 |
| ckb | 6518 / 6518 | 0 | 0 |

## Content (public set)

| store | present / public | field-complete | passes all checks |
|---|---|---|---|
| en/products | 218 / 218 | 218 | 218 |
| en/blog_posts | 117 / 117 | 117 | 117 |
| en/blog_categories | 8 / 8 | 8 | 8 |
| ckb/products | 218 / 218 | 218 | 217 |
| ckb/blog_posts | 117 / 117 | 117 | 117 |
| ckb/blog_categories | 8 / 8 | 8 | 8 |

## Findings by code

| code | count |
|---|---|
| content/ckb/chem-term | 1 |
| content/ckb/glossary | 3 |

## Error samples (first 60)

- [ckb] products/ywh-050#usageInstructions[0] — **chem-term** "nitrite" named in the source is absent from the translation

## Warning samples (first 40)

- [ckb] products/ywh-050#description — glossary ornamental-fish: expected "ماسی ڕازاندنەوە"
- [ckb] products/ywh-050#description — glossary gills: expected "ڕیشوو"
- [ckb] products/ywh-050#usageInstructions[0] — glossary nitrite: expected "نایترایت"
