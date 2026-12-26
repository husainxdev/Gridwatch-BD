// Public place shortcuts. These names do not identify current report areas.
export const neighborhoods = [
  {
    bn: "জিন্দাবাজার",
    en: "Zindabazar",
    aliases: ["জিন্দা বাজার", "zinda bazar"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-১ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-1 (likely)",
    feeders_bn: "১১ কেভি জিন্দাবাজার ও লালদীঘিরপাড় ফিডার",
    feeders_en: "11kV Zindabazar & Laldighirpar feeders",
    portal_url: "https://pdb1.sylhet.gov.bd/pages/notices",
  },
  {
    bn: "আম্বরখানা",
    en: "Ambarkhana",
    aliases: ["অম্বরখানা", "amborkhana"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-১ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-1 (likely)",
    feeders_bn: "১১ কেভি আম্বরখানা ও দরগাহ গেইট ফিডার",
    feeders_en: "11kV Ambarkhana & Dargah Gate feeders",
    portal_url: "https://pdb1.sylhet.gov.bd/pages/notices",
  },
  {
    bn: "উপশহর",
    en: "Upashahar",
    aliases: ["upashahar", "uposhohor"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-২ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-2 (likely)",
    feeders_bn: "৩৩ কেভি উপশহর ও এমসি কলেজ ফিডার",
    feeders_en: "33kV Upashahar & MC College feeders",
    portal_url: "https://pdb2.sylhet.gov.bd/pages/notices",
  },
  {
    bn: "শিবগঞ্জ",
    en: "Shibganj",
    aliases: ["shibgonj"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-২ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-2 (likely)",
    feeders_bn: "১১ কেভি শিবগঞ্জ ও উপশহর ফিডার",
    feeders_en: "11kV Shibganj & Upashahar feeders",
    portal_url: "https://pdb2.sylhet.gov.bd/pages/notices",
  },
  {
    bn: "মদিনা মার্কেট",
    en: "Madina Market",
    aliases: ["modina market"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-১ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-1 (likely)",
    feeders_bn: "১১ কেভি মদিনা মার্কেট ও পাঠানটুলা ফিডার",
    feeders_en: "11kV Madina Market & Pathantula feeders",
    portal_url: "https://pdb1.sylhet.gov.bd/pages/notices",
  },
  {
    bn: "টিলাগড়",
    en: "Tilagor",
    aliases: ["টিলাগড়", "tilagarh", "tilaghar"],
    division_bn: "বিপিডিবি সিলেট বিভাগ-২ / ৫ (সম্ভাব্য)",
    division_en: "BPDB Sylhet Division-2 / 5 (likely)",
    feeders_bn: "৩৩/১১ কেভি খাদিম ও এমসি কলেজ ফিডার",
    feeders_en: "33/11kV Khadim & MC College feeders",
    portal_url: "https://pdb5.sylhet.gov.bd/pages/notices",
  },
] as const;

export const SYLHET_HELPLINES = [
  {
    tel: "16200",
    label_bn: "বিপিডিবি হটলাইন",
    label_en: "BPDB hotline",
    display_bn: "১৬২০০",
    display_en: "16200",
  },
  {
    tel: "16899",
    label_bn: "পল্লী বিদ্যুৎ (পবিস)",
    label_en: "Palli Bidyut (PBS)",
    display_bn: "১৬৮৯৯",
    display_en: "16899",
  },
  {
    tel: "01755582412",
    label_bn: "বিপিডিবি সিলেট জোন",
    label_en: "BPDB Sylhet Zone",
    display_bn: "০১৭৫৫-৫৮২৪১২",
    display_en: "01755-582412",
  },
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
