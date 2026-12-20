# Translation validation (2026-12-20T23:30:00.028Z)

## UI bundles

| locale | present / total | errors | warnings |
|---|---|---|---|
| en | 6372 / 6372 | 0 | 0 |
| ckb | 6372 / 6372 | 0 | 0 |

## Content (public set)

| store | present / public | field-complete | passes all checks |
|---|---|---|---|
| en/products | 206 / 207 | 191 | 191 |
| en/blog_posts | 117 / 117 | 117 | 117 |
| en/blog_categories | 8 / 8 | 8 | 8 |
| ckb/products | 206 / 207 | 191 | 191 |
| ckb/blog_posts | 117 / 117 | 117 | 117 |
| ckb/blog_categories | 8 / 8 | 8 | 8 |

## Findings by code

| code | count |
|---|---|
| content/ckb/empty | 94 |
| content/ckb/glossary | 90 |
| content/ckb/incomplete | 15 |
| content/ckb/missing | 1 |
| content/ckb/small-number | 5 |
| content/ckb/tech-token | 3 |
| content/en/empty | 94 |
| content/en/incomplete | 15 |
| content/en/missing | 1 |
| content/en/small-number | 6 |
| content/en/tech-token | 3 |

## Error samples (first 60)

- [en] products/bamboo-leaves-10 — **missing** 
- [en] products/banana-leaf-stems-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/banana-leaf-stems-10#labelled.يحتاج.label — **empty** 
- [en] products/banana-leaf-stems-10#labelled.يحتاج.value — **empty** 
- [en] products/banana-leaf-stems-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/banana-leaf-stems-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/banana-leaf-stems-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/banana-leaf-stems-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/banana-leaves-4x4-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.القياس, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/banana-leaves-4x4-10#labelled.يحتاج.label — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.يحتاج.value — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.القياس.label — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.القياس.value — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/banana-leaves-4x4-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/casuarina-pods-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/casuarina-pods-10#safetyWarnings[0] — **tech-token** symbols missing: KH, pH
- [en] products/casuarina-pods-10#labelled.يحتاج.label — **empty** 
- [en] products/casuarina-pods-10#labelled.يحتاج.value — **empty** 
- [en] products/casuarina-pods-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/casuarina-pods-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/casuarina-pods-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/casuarina-pods-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/catappa-leaves-10 — **incomplete** specifications.benefits, specifications.usageInstructions, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/catappa-leaves-10#safetyWarnings[0] — **tech-token** symbols missing: KH, pH
- [en] products/catappa-leaves-10#labelled.يحتاج.label — **empty** 
- [en] products/catappa-leaves-10#labelled.يحتاج.value — **empty** 
- [en] products/catappa-leaves-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/catappa-leaves-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/catappa-leaves-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/catappa-leaves-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/cocoa-pod — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/cocoa-pod#labelled.يحتاج.label — **empty** 
- [en] products/cocoa-pod#labelled.يحتاج.value — **empty** 
- [en] products/cocoa-pod#labelled.أفضل استخدام.label — **empty** 
- [en] products/cocoa-pod#labelled.أفضل استخدام.value — **empty** 
- [en] products/cocoa-pod#labelled.محتويات العبوة.label — **empty** 
- [en] products/cocoa-pod#labelled.محتويات العبوة.value — **empty** 
- [en] products/coconut-curls-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/coconut-curls-10#labelled.يحتاج.label — **empty** 
- [en] products/coconut-curls-10#labelled.يحتاج.value — **empty** 
- [en] products/coconut-curls-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/coconut-curls-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/coconut-curls-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/coconut-curls-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/mulberry-leaves-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/mulberry-leaves-10#labelled.يحتاج.label — **empty** 
- [en] products/mulberry-leaves-10#labelled.يحتاج.value — **empty** 
- [en] products/mulberry-leaves-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/mulberry-leaves-10#labelled.أفضل استخدام.value — **empty** 
- [en] products/mulberry-leaves-10#labelled.محتويات العبوة.label — **empty** 
- [en] products/mulberry-leaves-10#labelled.محتويات العبوة.value — **empty** 
- [en] products/almond-bark-10 — **incomplete** specifications.benefits, specifications.safetyWarnings, specifications.labelled.يحتاج, specifications.labelled.أفضل استخدام, specifications.labelled.محتويات العبوة
- [en] products/almond-bark-10#safetyWarnings[1] — **tech-token** symbols missing: KH, pH
- [en] products/almond-bark-10#labelled.يحتاج.label — **empty** 
- [en] products/almond-bark-10#labelled.يحتاج.value — **empty** 
- [en] products/almond-bark-10#labelled.أفضل استخدام.label — **empty** 
- [en] products/almond-bark-10#labelled.أفضل استخدام.value — **empty** 

## Warning samples (first 40)

- [en] products/banana-leaves-4x4-10#safetyWarnings[0] — small-number numbers missing: 10
- [en] products/cinnamon-bark-5#cardBenefit — small-number numbers missing: 5
- [en] products/coco-palm-bract-10#benefits[1] — small-number numbers missing: 10
- [en] products/coco-palm-bract-10#cardBenefit — small-number numbers missing: 10
- [en] products/cocoa-leaves-10#labelled.الطول.value — small-number numbers missing: 10
- [en] products/lotus-pods-10#benefits[1] — small-number numbers missing: 9, 11
- [ckb] products/banana-leaf-stems-10#benefits[0] — glossary large: expected "گەورە"
- [ckb] products/banana-leaf-stems-10#benefits[1] — glossary cleaning: expected "پاککردنەوە"
- [ckb] products/banana-leaf-stems-10#usageInstructions[1] — glossary aquarium: expected "حەوز"
- [ckb] products/banana-leaf-stems-10#usageInstructions[1] — glossary gravel: expected "بەردەلانک"
- [ckb] products/banana-leaf-stems-10#safetyWarnings[1] — glossary filter: expected "فلتەر"
- [ckb] products/banana-leaf-stems-10#cardBenefit — glossary cleaning: expected "پاککردنەوە"
- [ckb] products/banana-leaves-4x4-10#description — glossary cm: expected "سم"
- [ckb] products/banana-leaves-4x4-10#benefits[1] — glossary fish: expected "ماسی"
- [ckb] products/banana-leaves-4x4-10#benefits[1] — glossary plant: expected "ڕووەک"
- [ckb] products/banana-leaves-4x4-10#usageInstructions[0] — glossary aquarium: expected "حەوز"
- [ckb] products/banana-leaves-4x4-10#safetyWarnings[0] — glossary small: expected "بچووک"
- [ckb] products/banana-leaves-4x4-10#safetyWarnings[0] — small-number numbers missing: 10
- [ckb] products/banana-leaves-4x4-10#safetyWarnings[1] — glossary filter: expected "فلتەر"
- [ckb] products/banana-leaves-4x4-10#cardBenefit — glossary fish: expected "ماسی"
- [ckb] products/casuarina-pods-10#description — glossary filter: expected "فلتەر"
- [ckb] products/casuarina-pods-10#description — glossary tannins: expected "تانین"
- [ckb] products/casuarina-pods-10#benefits[1] — glossary fish: expected "ماسی"
- [ckb] products/casuarina-pods-10#benefits[1] — glossary gravel: expected "بەردەلانک"
- [ckb] products/casuarina-pods-10#usageInstructions[2] — glossary ph: expected "pH"
- [ckb] products/casuarina-pods-10#safetyWarnings[0] — glossary ph: expected "pH"
- [ckb] products/casuarina-pods-10#safetyWarnings[1] — glossary fish: expected "ماسی"
- [ckb] products/casuarina-pods-10#cardBenefit — glossary fish: expected "ماسی"
- [ckb] products/casuarina-pods-10#cardBenefit — glossary food: expected "خۆراک"
- [ckb] products/catappa-leaves-10#description — glossary filter: expected "فلتەر"
- [ckb] products/catappa-leaves-10#description — glossary payment: expected "پارەدان"
- [ckb] products/catappa-leaves-10#safetyWarnings[0] — glossary ph: expected "pH"
- [ckb] products/catappa-leaves-10#safetyWarnings[1] — glossary fish: expected "ماسی"
- [ckb] products/cocoa-pod#benefits[1] — glossary fish: expected "ماسی"
- [ckb] products/cocoa-pod#usageInstructions[2] — glossary maintenance: expected "چاودێری"
- [ckb] products/coconut-curls-10#description — glossary food: expected "خۆراک"
- [ckb] products/coconut-curls-10#usageInstructions[1] — glossary aquarium: expected "حەوز"
- [ckb] products/coconut-curls-10#safetyWarnings[0] — glossary fish: expected "ماسی"
- [ckb] products/coconut-curls-10#safetyWarnings[0] — glossary filter: expected "فلتەر"
- [ckb] products/coconut-curls-10#safetyWarnings[1] — glossary aquarium: expected "حەوز"
