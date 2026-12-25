export const contactsCheckedOn = "2026-12-20";

export const utilityBoundaryNote = [
  "সীমান্তবর্তী এলাকার বাসিন্দারা কল করার আগে নিজের বিদ্যুৎ বিলে লেখা দপ্তর বা বিক্রয় ও বিতরণ বিভাগের নাম মিলিয়ে নিশ্চিত হয়ে নিন।",
  "Residents near utility boundaries should check their electricity bill to verify their exact office or Sales & Distribution division before calling.",
] as const;

type Source = {
  url: string;
  updatedOn: string | null;
};

export type UtilityContact = {
  id: string;
  category: "national" | "bpdb_sylhet" | "sylhet_pbs_1" | "sylhet_pbs_2";
  provider: readonly [string, string];
  label: readonly [string, string];
  phone: string;
  phones: readonly string[];
  scope: readonly [string, string];
  aliases: readonly string[];
  source: Source;
  datedDirectory: boolean;
};

const controlRoom: Source = {
  url: "https://powerdivision.gov.bd/pages/static-pages/694032a435ce18e1c055fd65",
  updatedOn: "2026-09-16",
};

const pgcbSource: Source = {
  url: "https://pgcb.gov.bd/",
  updatedOn: null,
};

const bpdbSylhetZone: Source = {
  url: "https://pdb.sylhetdiv.gov.bd/pages/static-pages/%E0%A6%AF%E0%A7%8B%E0%A6%97%E0%A6%BE%E0%A6%AF%E0%A7%8B%E0%A6%97-45221d-696cb54ec4774958d7ba4e79",
  updatedOn: null,
};

const bpdbSnd1: Source = {
  url: "https://pdb1.sylhet.gov.bd/",
  updatedOn: null,
};

const bpdbSnd4: Source = {
  url: "https://pdb4.sylhet.gov.bd/",
  updatedOn: null,
};

const pbs1Directory: Source = {
  url: "https://pbs1.sylhet.gov.bd/pages/static-pages/696cb410c4774958d7ba31af",
  updatedOn: "2025-09-01",
};

const pbs2Directory: Source = {
  url: "https://pbs2.sylhet.gov.bd/pages/static-pages/696ca21bc4774958d7b932b9",
  updatedOn: "2022-08-13",
};

export function toTelHref(value: string): string {
  const digits = value
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[^0-9+]/g, "");
  return `tel:${digits}`;
}

export const sylhetUtilityContacts: readonly UtilityContact[] = [
  // --- National ---
  {
    id: "power-division",
    category: "national",
    provider: ["বিদ্যুৎ বিভাগ", "Power Division"],
    label: ["বিদ্যুৎ বিভাগ কেন্দ্রীয় হটলাইন", "Power Division central hotline"],
    phone: "16999",
    phones: ["16999"],
    scope: [
      "জাতীয় বিদ্যুৎ অভিযোগ ও তথ্য সেবা",
      "National electricity complaint and information hotline",
    ],
    aliases: [
      "বিদ্যুৎ বিভাগ",
      "Power Division",
      "16999",
      "১৬৯৯৯",
      "জাতীয় বিদ্যুৎ হটলাইন",
    ],
    source: controlRoom,
    datedDirectory: false,
  },
  {
    id: "bpdb",
    category: "national",
    provider: ["বিউবো", "BPDB"],
    label: ["বিউবো কল সেন্টার", "BPDB call centre"],
    phone: "16200",
    phones: ["16200"],
    scope: ["বিউবো গ্রাহক", "BPDB customers"],
    aliases: ["বিউবো", "বিপিডিবি", "BPDB", "PDB", "16200", "১৬২০০"],
    source: controlRoom,
    datedDirectory: false,
  },
  {
    id: "palli",
    category: "national",
    provider: [
      "বাংলাদেশ পল্লী বিদ্যুতায়ন বোর্ড (বিআরইবি)",
      "BREB / Palli Bidyut",
    ],
    label: [
      "পল্লী বিদ্যুৎ (বিআরইবি) কল সেন্টার",
      "BREB / Palli Bidyut call centre",
    ],
    phone: "16899",
    phones: ["16899"],
    scope: ["পল্লী বিদ্যুৎ সমিতির গ্রাহক", "BREB / Palli Bidyut customers"],
    aliases: [
      "পল্লী বিদ্যুৎ",
      "বিআরইবি",
      "BREB",
      "REB",
      "Palli Bidyut",
      "16899",
      "১৬৮৯৯",
    ],
    source: controlRoom,
    datedDirectory: false,
  },
  {
    id: "pgcb",
    category: "national",
    provider: ["পাওয়ার গ্রিড বাংলাদেশ (পিজিসিবি)", "PGCB"],
    label: [
      "পিজিসিবি জাতীয় গ্রিড তথ্য কক্ষ",
      "PGCB national grid control / head office",
    ],
    phone: "02226600969",
    phones: ["02-226600969"],
    scope: [
      "জাতীয় সঞ্চালন গ্রিড (স্থানীয় সংযোগ অভিযোগের জন্য নয়)",
      "National transmission grid (not for household line complaints)",
    ],
    aliases: [
      "পিজিসিবি",
      "PGCB",
      "Power Grid",
      "পাওয়ার গ্রিড",
      "02-226600969",
      "02226600969",
    ],
    source: pgcbSource,
    datedDirectory: false,
  },

  // --- BPDB Sylhet ---
  {
    id: "bpdb-sylhet-ce",
    category: "bpdb_sylhet",
    provider: ["বিপিডিবি সিলেট বিতরণ অঞ্চল", "BPDB Sylhet"],
    label: [
      "বিউবো সিলেট প্রধান প্রকৌশলী (CE)",
      "BPDB Sylhet Chief Engineer (CE)",
    ],
    phone: "01755582412",
    phones: ["01755-582412"],
    scope: [
      "বিউবো সিলেট বিতরণ অঞ্চলের প্রধান প্রকৌশলীর দপ্তর",
      "Office of the Chief Engineer, BPDB Sylhet Distribution Zone",
    ],
    aliases: [
      "বিপিডিবি সিলেট প্রধান প্রকৌশলী",
      "বিউবো সিলেট CE",
      "BPDB Sylhet CE",
      "Chief Engineer Sylhet",
      "01755-582412",
    ],
    source: bpdbSylhetZone,
    datedDirectory: false,
  },
  {
    id: "ambarkhana",
    category: "bpdb_sylhet",
    provider: ["বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১", "BPDB Sylhet S&D-1"],
    label: [
      "আম্বরখানা অভিযোগ কেন্দ্র (বিউবো বি ও বি-১)",
      "Ambarkhana complaint desk (BPDB Sylhet S&D-1)",
    ],
    phone: "01786958120",
    phones: ["02997700427", "01786-958120"],
    scope: [
      "বিউবো, সিলেট বিক্রয় ও বিতরণ বিভাগ ১-এর প্রকাশিত কেন্দ্র",
      "Desk listed by BPDB Sylhet Sales and Distribution Division 1",
    ],
    aliases: [
      "আম্বরখানা",
      "অম্বরখানা",
      "Ambarkhana",
      "Amborkhana",
      "BPDB Sylhet S&D-1",
      "S&D-1",
      "বিউবো বি ও বি ১",
      "বিক্রয় ও বিতরণ বিভাগ ১",
      "02997700427",
      "01786-958120",
      "01786958120",
    ],
    source: bpdbSnd1,
    datedDirectory: false,
  },
  {
    id: "bpdb-snd1-xen",
    category: "bpdb_sylhet",
    provider: ["বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১", "BPDB Sylhet S&D-1"],
    label: [
      "বিউবো সিলেট বি ও বি-১ নির্বাহী প্রকৌশলী (XEN)",
      "BPDB Sylhet S&D-1 Executive Engineer (XEN)",
    ],
    phone: "01755582335",
    phones: ["01755-582335"],
    scope: [
      "বিউবো সিলেট বিক্রয় ও বিতরণ বিভাগ-১ (আম্বরখানা, চৌহাট্টা, জিন্দাবাজার, লামাবাজার)",
      "BPDB Sylhet S&D-1 (Ambarkhana, Chouhatta, Zindabazar, Lamabazar)",
    ],
    aliases: [
      "আম্বরখানা",
      "Ambarkhana",
      "চৌহাট্টা",
      "Chouhatta",
      "জিন্দাবাজার",
      "Zindabazar",
      "লামাবাজার",
      "Lamabazar",
      "BPDB Sylhet S&D-1",
      "S&D-1 XEN",
      "বি ও বি ১",
      "01755-582335",
    ],
    source: bpdbSnd1,
    datedDirectory: false,
  },
  {
    id: "bpdb-mirzajangal",
    category: "bpdb_sylhet",
    provider: ["বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১", "BPDB Sylhet S&D-1"],
    label: [
      "মিরজাজাঙ্গাল অভিযোগ কেন্দ্র (বিউবো সিলেট)",
      "Mirzajangal complaint desk (BPDB Sylhet)",
    ],
    phone: "0821717037",
    phones: ["0821-717037"],
    scope: [
      "মিরজাজাঙ্গাল ও পার্শ্ববর্তী বিউবো বিতরণ এলাকা",
      "Mirzajangal BPDB distribution complaint desk",
    ],
    aliases: [
      "মিরজাজাঙ্গাল",
      "মির্জাজাঙ্গাল",
      "Mirzajangal",
      "Mirzajanggal",
      "0821-717037",
      "0821717037",
    ],
    source: bpdbSylhetZone,
    datedDirectory: false,
  },
  {
    id: "bpdb-snd4-xen",
    category: "bpdb_sylhet",
    provider: ["বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-৪", "BPDB Sylhet S&D-4"],
    label: [
      "বিউবো সিলেট বি ও বি-৪ নির্বাহী প্রকৌশলী (XEN)",
      "BPDB Sylhet S&D-4 Executive Engineer (XEN)",
    ],
    phone: "01766675044",
    phones: ["01766-675044"],
    scope: [
      "বিউবো সিলেট বিক্রয় ও বিতরণ বিভাগ-৪ (মদিনা মার্কেট, আখালিয়া, কুমারগাঁও, টুকেরবাজার)",
      "BPDB Sylhet S&D-4 (Madina Market, Akhalia, Kumargaon, Tuker Bazar)",
    ],
    aliases: [
      "মদিনা মার্কেট",
      "Madina Market",
      "Modina Market",
      "আখালিয়া",
      "আখালিয়া",
      "Akhalia",
      "কুমারগাঁও",
      "Kumargaon",
      "টুকেরবাজার",
      "Tuker Bazar",
      "Tukerbazar",
      "BPDB Sylhet S&D-4",
      "S&D-4 XEN",
      "বি ও বি ৪",
      "01766-675044",
    ],
    source: bpdbSnd4,
    datedDirectory: false,
  },

  // --- Sylhet PBS-1 ---
  {
    id: "pbs1-hq",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ সদর অভিযোগ কেন্দ্র",
      "Sylhet PBS 1 headquarters complaint desk",
    ],
    phone: "01769401877",
    phones: ["01769-401877"],
    scope: [
      "সিলেট পবিস–১ সদর দপ্তরের প্রকাশিত কেন্দ্র",
      "Desk listed at Sylhet PBS 1 headquarters",
    ],
    aliases: [
      "সিলেট পবিস ১",
      "সিলেট পল্লী বিদ্যুৎ ১",
      "Sylhet PBS-1",
      "Sylhet PBS 1 HQ",
      "গোটাটিকর",
      "Gotatikar",
      "01769-401877",
    ],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-dakshin-surma",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · দক্ষিণ সুরমা অফিস",
      "Sylhet PBS-1 · Dakshin Surma Office",
    ],
    phone: "01769401886",
    phones: ["01769-401886"],
    scope: [
      "দক্ষিণ সুরমা উপজেলা (সিলেট পবিস–১)",
      "Dakshin Surma upazila (Sylhet PBS-1)",
    ],
    aliases: [
      "দক্ষিণ সুরমা",
      "দক্ষিন সুরমা",
      "Dakshin Surma",
      "Dakshinsurma",
      "South Surma",
      "01769-401886",
    ],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-golapganj",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · গোলাপগঞ্জ জোনাল অফিস",
      "Sylhet PBS-1 · Golapganj Zonal Office",
    ],
    phone: "01769401870",
    phones: ["01769-401870"],
    scope: [
      "গোলাপগঞ্জ উপজেলা (সিলেট পবিস–১)",
      "Golapganj upazila (Sylhet PBS-1)",
    ],
    aliases: [
      "গোলাপগঞ্জ",
      "Golapganj",
      "Golapgonj",
      "গোলাপগঞ্জ উপজেলা",
      "Golapganj Upazila",
      "01769-401870",
    ],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-beanibazar",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · বিয়ানীবাজার জোনাল অফিস",
      "Sylhet PBS-1 · Beanibazar Zonal Office",
    ],
    phone: "01769401869",
    phones: ["01769-401869"],
    scope: [
      "বিয়ানীবাজার উপজেলা (সিলেট পবিস–১)",
      "Beanibazar upazila (Sylhet PBS-1)",
    ],
    aliases: [
      "বিয়ানীবাজার",
      "বিয়ানীবাজার",
      "Beanibazar",
      "Bianibazar",
      "Beani Bazar",
      "01769-401869",
    ],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-osmani-nagar",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · ওসমানীনগর জোনাল অফিস",
      "Sylhet PBS-1 · Osmani Nagar Zonal Office",
    ],
    phone: "01769401872",
    phones: ["01769-401872"],
    scope: [
      "ওসমানীনগর উপজেলা (সিলেট পবিস–১)",
      "Osmani Nagar upazila (Sylhet PBS-1)",
    ],
    aliases: [
      "ওসমানীনগর",
      "ওসমানী নগর",
      "Osmani Nagar",
      "Osmaninagar",
      "01769-401872",
    ],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-bishwanath",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · বিশ্বনাথ জোনাল অফিস",
      "Sylhet PBS-1 · Bishwanath Zonal Office",
    ],
    phone: "01769401873",
    phones: ["01769-401873"],
    scope: [
      "বিশ্বনাথ উপজেলা (সিলেট পবিস–১)",
      "Bishwanath upazila (Sylhet PBS-1)",
    ],
    aliases: ["বিশ্বনাথ", "Bishwanath", "Biswanath", "01769-401873"],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-zakiganj",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · জকিগঞ্জ জোনাল অফিস",
      "Sylhet PBS-1 · Zakiganj Zonal Office",
    ],
    phone: "01769401871",
    phones: ["01769-401871"],
    scope: ["জকিগঞ্জ উপজেলা (সিলেট পবিস–১)", "Zakiganj upazila (Sylhet PBS-1)"],
    aliases: ["জকিগঞ্জ", "Zakiganj", "Jakiganj", "Zakigonj", "01769-401871"],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-fenchuganj",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: [
      "সিলেট পবিস–১ · ফেঞ্চুগঞ্জ অফিস",
      "Sylhet PBS-1 · Fenchuganj Office",
    ],
    phone: "01769401874",
    phones: ["01769-401874"],
    scope: [
      "ফেঞ্চুগঞ্জ উপজেলা (সিলেট পবিস–১)",
      "Fenchuganj upazila (Sylhet PBS-1)",
    ],
    aliases: ["ফেঞ্চুগঞ্জ", "Fenchuganj", "Fenchugonj", "01769-401874"],
    source: pbs1Directory,
    datedDirectory: true,
  },
  {
    id: "pbs1-balaganj",
    category: "sylhet_pbs_1",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-১", "Sylhet PBS-1"],
    label: ["সিলেট পবিস–১ · বালাগঞ্জ অফিস", "Sylhet PBS-1 · Balaganj Office"],
    phone: "01769401875",
    phones: ["01769-401875"],
    scope: [
      "বালাগঞ্জ উপজেলা (সিলেট পবিস–১)",
      "Balaganj upazila (Sylhet PBS-1)",
    ],
    aliases: ["বালাগঞ্জ", "Balaganj", "Balagonj", "01769-401875"],
    source: pbs1Directory,
    datedDirectory: true,
  },

  // --- Sylhet PBS-2 ---
  {
    id: "pbs2-hq",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ সদর অভিযোগ কেন্দ্র",
      "Sylhet PBS 2 headquarters complaint desk",
    ],
    phone: "01769401895",
    phones: ["01769-401895"],
    scope: [
      "সিলেট পবিস–২ সদর দপ্তরের প্রকাশিত কেন্দ্র",
      "Desk listed at Sylhet PBS 2 headquarters",
    ],
    aliases: [
      "সিলেট পবিস ২",
      "সিলেট পল্লী বিদ্যুৎ ২",
      "Sylhet PBS-2",
      "Sylhet PBS 2 HQ",
      "জৈন্তাপুর",
      "Jaintiapur",
      "দরবস্ত",
      "Darbasta",
      "01769-401895",
    ],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-gowainghat",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · গোয়াইনঘাট অফিস",
      "Sylhet PBS-2 · Gowainghat Office",
    ],
    phone: "01769401896",
    phones: ["01769-401896"],
    scope: [
      "গোয়াইনঘাট উপজেলা (সিলেট পবিস–২)",
      "Gowainghat upazila (Sylhet PBS-2)",
    ],
    aliases: [
      "গোয়াইনঘাট",
      "গোয়াইনঘাট",
      "Gowainghat",
      "Goainghat",
      "01769-401896",
    ],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-shiber-bazar",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · শিবের বাজার সাব-জোনাল অফিস",
      "Sylhet PBS-2 · Shiber Bazar Sub-Zonal Office",
    ],
    phone: "01769401898",
    phones: ["01769-401898"],
    scope: [
      "শিবের বাজার এলাকা (সিলেট পবিস–২)",
      "Shiber Bazar area (Sylhet PBS-2)",
    ],
    aliases: [
      "শিবের বাজার",
      "শিবেরবাজার",
      "Shiber Bazar",
      "Shiberbazar",
      "01769-401898",
    ],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-gachbari",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · গাছবাড়ী সাব-জোনাল অফিস",
      "Sylhet PBS-2 · Gachbari Sub-Zonal Office",
    ],
    phone: "01769401900",
    phones: ["01769-401900"],
    scope: ["গাছবাড়ী এলাকা (সিলেট পবিস–২)", "Gachbari area (Sylhet PBS-2)"],
    aliases: ["গাছবাড়ী", "গাছবাড়ি", "Gachbari", "Gachhbari", "01769-401900"],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-kanaighat",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · কানাইঘাট জোনাল অফিস",
      "Sylhet PBS-2 · Kanaighat Zonal Office",
    ],
    phone: "01769400802",
    phones: ["01769-400802"],
    scope: [
      "কানাইঘাট উপজেলা (সিলেট পবিস–২)",
      "Kanaighat upazila (Sylhet PBS-2)",
    ],
    aliases: ["কানাইঘাট", "Kanaighat", "01769-400802"],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-companiganj",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · কোম্পানীগঞ্জ জোনাল অফিস",
      "Sylhet PBS-2 · Companiganj Zonal Office",
    ],
    phone: "01769400803",
    phones: ["01769-400803"],
    scope: [
      "কোম্পানীগঞ্জ উপজেলা (সিলেট পবিস–২)",
      "Companiganj upazila (Sylhet PBS-2)",
    ],
    aliases: [
      "কোম্পানীগঞ্জ",
      "কোম্পানিগঞ্জ",
      "Companiganj",
      "Companyganj",
      "01769-400803",
    ],
    source: pbs2Directory,
    datedDirectory: true,
  },
  {
    id: "pbs2-salutikor",
    category: "sylhet_pbs_2",
    provider: ["সিলেট পল্লী বিদ্যুৎ সমিতি-২", "Sylhet PBS-2"],
    label: [
      "সিলেট পবিস–২ · সালুটিকর অভিযোগ কেন্দ্র",
      "Sylhet PBS-2 · Salutikor Complaint Centre",
    ],
    phone: "01769401897",
    phones: ["01769-401897"],
    scope: ["সালুটিকর এলাকা (সিলেট পবিস–২)", "Salutikor area (Sylhet PBS-2)"],
    aliases: ["সালুটিকর", "Salutikor", "Salutikar", "01769-401897"],
    source: pbs2Directory,
    datedDirectory: true,
  },
] as const;

function normalizeUtilityQuery(value: string): string {
  return (value || "")
    .normalize("NFKC")
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/য়/g, "য়")
    .replace(/ড়/g, "ড়")
    .replace(/ঢ়/g, "ঢ়")
    .replace(/[–—\-/·]/g, " ")
    .replace(/[^\p{L}\p{N}\p{M}\s&]/gu, " ")
    .toLocaleLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function searchUtilityContacts(query: string): UtilityContact[] {
  const term = normalizeUtilityQuery(query);
  const compact = term.replace(/\s+/g, "");
  if (!term) return [...sylhetUtilityContacts];

  const words = term.split(" ");
  const scored: { rank: number; index: number; item: UtilityContact }[] = [];

  sylhetUtilityContacts.forEach((item, index) => {
    const aliasNorms = item.aliases.map(normalizeUtilityQuery);
    const aliasCompacts = aliasNorms.map((a) => a.replace(/\s+/g, ""));
    const fields = [
      ...aliasNorms,
      normalizeUtilityQuery(item.label[0]),
      normalizeUtilityQuery(item.label[1]),
      normalizeUtilityQuery(item.provider[0]),
      normalizeUtilityQuery(item.provider[1]),
      normalizeUtilityQuery(item.scope[0]),
      normalizeUtilityQuery(item.scope[1]),
      ...item.phones.map(normalizeUtilityQuery),
    ];
    const compacts = fields.map((f) => f.replace(/\s+/g, ""));

    let rank = -1;
    if (
      aliasNorms.includes(term) ||
      (compact && aliasCompacts.includes(compact))
    ) {
      rank = 0;
    } else if (
      aliasNorms.some((a) => a.startsWith(term)) ||
      (compact && aliasCompacts.some((a) => a.startsWith(compact)))
    ) {
      rank = 1;
    } else if (fields.some((f) => f.startsWith(term))) {
      rank = 2;
    } else if (
      words.every((w) => fields.some((f) => f.includes(w))) ||
      (compact && compacts.some((c) => c.includes(compact)))
    ) {
      rank = 3;
    }

    if (rank >= 0) {
      scored.push({ rank, index, item });
    }
  });

  return scored
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}
