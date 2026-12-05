export const shrimpCareSources = {
    wallCleaning: "https://www.aqueon.com/articles/aquarium-cleaning-checklist",
    siphonCleaning: "https://www.aquavoiq.com/products/yee-c5-1144-1a",
    powerheadFlow: "https://www.aquariumcoop.com/blogs/faqs/do-i-need-a-power-head",
    breederNet: "https://www.aquavoiq.com/products/houyi-gauze-isolation-net",
    javaFern: "https://tropica.com/products/microsorum-pteropus-008-xl",
    flourishExcel: "https://www.seachem.com/flourish-excel.php",
    anubiasNana: "https://tropica.com/products/anubias-barteri-nana-101",
    rhizomePlanting: "https://www.aquariumcoop.com/blogs/faqs/how-to-plant-anubias-and-java-fern",
    goldfishHousing: "https://kb.rspca.org.au/categories/companion-animals/fish/how-should-i-care-for-my-goldfish",
    fancyGoldfish: "https://ornamentalfish.org/what-we-do/advice-information/care-sheets/caresheets-coldwater-fish/how-to-look-after-fancy-goldfish/",
    goldfishHusbandry: "https://ornamentalfish.org/what-we-do/advice-information/care-sheets/caresheets-coldwater-fish/how-to-look-after-goldfish-in-an-aquarium-fishtank/",
    feedingRing: "https://oceannutrition.com/product/feeding-station/",
    holidayFeeding: "https://www.rspca.org.uk/documents/1494939/7712578/Freshwater%20Fish%20Care.pdf/0116d9d9-8ab7-18f0-eba8-628f5eff612e?t=1553271150741#page=4",
    smallMouthFood: "https://hikariusa.com/tropical_folder/micro_pellets.html",
    portionedFood: "https://www.oase.com/en/aquarium/how-to-guides/what-to-do-before-during-after-a-vacation",
    backupAir: "https://www.aquavoiq.com/products/hygger-rechargeable-air-pump-1-5w",
    intakeSleeve: "https://www.aquariumcoop.com/blogs/faqs/which-pre-filter-sponge-should-i-get",
    intakeGuard: "https://www.aquavoiq.com/products/voonline-filter-intake-guards",
    mediaVolume: "https://www.seachem.com/matrix.php",
    externalThermometer: "https://www.jbl.de/en-ie/productsv2/detail/25153081",
    thermometerProbe: "https://zoomed.com/digital-thermometer/",
    breederFit: "https://www.aquavoiq.com/products/c4-1008",
    tankSupport: "https://www.aquavoiq.com/products/yxl-003",
    aquariumEquipment: "https://www.rspca.org.uk/adviceandwelfare/pets/fish/environment",
    filterFlow: "https://www.aquavoiq.com/en/guides/filter-choice",
    filterMedia: "https://fluvalaquatics.com/careguides/fluval-aquarium-care-guide.pdf#page=12",
    depthPerspective: "https://www.aquasabi.de/aquascaping-wiki-en_aquascaping_creating-a-three-dimensional-layout-with-a-pronounced-sense-of-depth",
    phoneCamera: "https://www.samsung.com/ae/support/mobile-devices/how-to-use-the-cameras-pro-mode-on-samsung-galaxy-phones/",
    fishEmergencies: "https://www.merckvetmanual.com/all-other-pets/fish/emergencies-of-fish",
    waterQuality: "https://kb.rspca.org.au/categories/companion-animals/fish/why-is-water-quality-important-when-setting-up-a-fish-aquarium",
    environmentalHazards: "https://www.merckvetmanual.com/exotic-and-laboratory-animals/aquatic-systems/environmental-diseases-of-aquatic-animals-in-aquatic-systems",
    powerOutages: "https://ccmedia.fdacs.gov/content/download/119968/file/uf-ifas-extension-how-to-save-your-fish.pdf",
    waterClarity: "https://www.aqueon.com/articles/fix-cloudy-water-in-a-new-and-existing-tank",
} as const;

export type ShrimpCareSource = keyof typeof shrimpCareSources;
const sourceIds = Object.keys(shrimpCareSources) as ShrimpCareSource[];

export function trustedShrimpCareSources(urls: unknown): ShrimpCareSource[] {
    if (!Array.isArray(urls)) return [];
    return sourceIds.filter(id => urls.includes(shrimpCareSources[id]));
}
