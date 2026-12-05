export const shrimpCareSources = {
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
