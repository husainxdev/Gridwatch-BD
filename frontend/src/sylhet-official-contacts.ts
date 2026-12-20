export const contactsCheckedOn = "2026-12-20";

type Source = {
  url: string;
  updatedOn: string | null;
};

const controlRoom: Source = {
  url: "https://powerdivision.gov.bd/pages/static-pages/694032a435ce18e1c055fd65",
  updatedOn: "2026-09-16",
};

export const sylhetUtilityContacts = [
  {
    id: "bpdb",
    label: ["বিউবো কল সেন্টার", "BPDB call centre"],
    phone: "16200",
    scope: ["বিউবো গ্রাহক", "BPDB customers"],
    source: controlRoom,
    datedDirectory: false,
  },
  {
    id: "palli",
    label: ["পল্লী বিদ্যুৎ কল সেন্টার", "Palli Bidyut call centre"],
    phone: "16899",
    scope: ["পল্লী বিদ্যুৎ সমিতির গ্রাহক", "Palli Bidyut customers"],
    source: controlRoom,
    datedDirectory: false,
  },
  {
    id: "ambarkhana",
    label: ["আম্বরখানা অভিযোগ কেন্দ্র", "Ambarkhana complaint desk"],
    phone: "01786958120",
    scope: [
      "বিউবো, সিলেট বিক্রয় ও বিতরণ বিভাগ ১-এর প্রকাশিত কেন্দ্র",
      "Desk listed by BPDB Sylhet Sales and Distribution Division 1",
    ],
    source: { url: "https://pdb1.sylhet.gov.bd/", updatedOn: null },
    datedDirectory: false,
  },
  {
    id: "pbs1-hq",
    label: [
      "সিলেট পবিস–১ সদর অভিযোগ কেন্দ্র",
      "Sylhet PBS 1 headquarters complaint desk",
    ],
    phone: "01769401877",
    scope: [
      "সিলেট পবিস–১ সদর দপ্তরের প্রকাশিত কেন্দ্র",
      "Desk listed at Sylhet PBS 1 headquarters",
    ],
    source: {
      url: "https://pbs1.sylhet.gov.bd/pages/static-pages/696cb410c4774958d7ba31af",
      updatedOn: "2025-09-01",
    },
    datedDirectory: true,
  },
  {
    id: "pbs2-hq",
    label: [
      "সিলেট পবিস–২ সদর অভিযোগ কেন্দ্র",
      "Sylhet PBS 2 headquarters complaint desk",
    ],
    phone: "01769401895",
    scope: [
      "সিলেট পবিস–২ সদর দপ্তরের প্রকাশিত কেন্দ্র",
      "Desk listed at Sylhet PBS 2 headquarters",
    ],
    source: {
      url: "https://pbs2.sylhet.gov.bd/pages/static-pages/696ca21bc4774958d7b932b9",
      updatedOn: "2022-08-13",
    },
    datedDirectory: true,
  },
] as const;
