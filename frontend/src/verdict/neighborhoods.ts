// Public place shortcuts. These names do not identify current report areas.
export const neighborhoods = [
  {
    bn: "জিন্দাবাজার",
    en: "Zindabazar",
    aliases: ["জিন্দা বাজার", "zinda bazar"],
  },
  { bn: "আম্বরখানা", en: "Ambarkhana", aliases: ["অম্বরখানা", "amborkhana"] },
  { bn: "উপশহর", en: "Upashahar", aliases: ["upashahar", "uposhohor"] },
  { bn: "শিবগঞ্জ", en: "Shibganj", aliases: ["shibgonj"] },
  { bn: "মদিনা মার্কেট", en: "Madina Market", aliases: ["modina market"] },
  { bn: "টিলাগড়", en: "Tilagor", aliases: ["টিলাগড়", "tilagarh", "tilaghar"] },
] as const;

export type Neighborhood = (typeof neighborhoods)[number];

export function searchNeighborhoods(query: string) {
  const normalize = (value: string) =>
    value.normalize("NFC").toLowerCase().replace(/\s+/g, "");
  const term = normalize(query);
  return term
    ? neighborhoods.filter((place) =>
        [place.bn, place.en, ...place.aliases].some((name) =>
          normalize(name).includes(term),
        ),
      )
    : [];
}
