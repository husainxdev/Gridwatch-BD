export interface DistributionCompany {
  code: "BPDB" | "BREB" | "DPDC" | "DESCO" | "WZPDCL" | "NESCO";
  nameEn: string;
  nameBn: string;
  shortRoleEn: string;
  shortRoleBn: string;
  officialUrl: string;
  helpline: string;
  zones: string[];
  circles: string[];
  divisions: string[];
  districts: string[];
}

export const DISTRIBUTOR_DIRECTORY_AS_OF = "2026-12-30";

/**
 * Normalized reference directory of Bangladesh's 6 official electricity
 * distribution utilities under the Ministry of Power, Energy and Mineral Resources.
 */
export const BANGLADESH_DISTRIBUTORS: readonly DistributionCompany[] = [
  {
    code: "BPDB",
    nameEn: "Bangladesh Power Development Board",
    nameBn: "বাংলাদেশ বিদ্যুৎ উন্নয়ন বোর্ড (বিউবো)",
    shortRoleEn:
      "Urban distribution in Chattogram, Sylhet, Cumilla & Mymensingh zones",
    shortRoleBn:
      "চট্টগ্রাম, সিলেট, কুমিল্লা ও ময়মনসিংহ জোনে শহরাঞ্চলের বিদ্যুৎ বিতরণ",
    officialUrl: "https://bpdb.gov.bd/",
    helpline: "16200",
    zones: [
      "Sylhet Zone",
      "Chattogram Zone",
      "Cumilla Zone",
      "Mymensingh Zone",
    ],
    circles: [
      "Sylhet Distribution Circle",
      "Moulvibazar Circle",
      "Chattogram Metro Circle",
      "Cumilla Circle",
      "Mymensingh Circle",
    ],
    divisions: [
      "Sales & Distribution Division-1 (Sylhet)",
      "Sales & Distribution Division-2 (Sylhet)",
      "Sales & Distribution Division-3 (Sylhet)",
      "Sales & Distribution Division-4 (Sylhet)",
      "Agrabad Division",
      "Cumilla S&D-1",
    ],
    districts: [
      "Sylhet",
      "Moulvibazar",
      "Habiganj",
      "Sunamganj",
      "Chattogram",
      "Cox's Bazar",
      "Cumilla",
      "Noakhali",
      "Mymensingh",
    ],
  },
  {
    code: "BREB",
    nameEn: "Bangladesh Rural Electrification Board (REB / PBS)",
    nameBn: "বাংলাদেশ পল্লী বিদ্যুতায়ন বোর্ড (আরইবি / পল্লী বিদ্যুৎ)",
    shortRoleEn:
      "Nationwide rural distribution via 80 Palli Bidyut Samities (PBS)",
    shortRoleBn:
      "৮০টি পল্লী বিদ্যুৎ সমিতির মাধ্যমে সারা দেশের গ্রামীণ বিদ্যুৎ বিতরণ",
    officialUrl: "https://reb.gov.bd/",
    helpline: "16899",
    zones: [
      "Dhaka PBS Zone",
      "Sylhet PBS Zone",
      "Chattogram PBS Zone",
      "Rajshahi PBS Zone",
      "Khulna PBS Zone",
    ],
    circles: [
      "Sylhet PBS-1 (Gotatikor)",
      "Sylhet PBS-2 (Jaintiapur)",
      "Dhaka PBS-1",
      "Gazipur PBS-1",
      "Mymensingh PBS-1",
    ],
    divisions: [
      "Zonal Office Golapganj",
      "Zonal Office Beanibazar",
      "Zonal Office Bishwanath",
      "Zonal Office Savar",
      "Zonal Office Gazipur",
    ],
    districts: [
      "All 64 Districts (Rural & Upazila Areas)",
      "Sylhet",
      "Dhaka",
      "Gazipur",
      "Narayanganj",
      "Cumilla",
      "Bogura",
    ],
  },
  {
    code: "DPDC",
    nameEn: "Dhaka Power Distribution Company Ltd.",
    nameBn: "ঢাকা পাওয়ার ডিস্ট্রিবিউশন কোম্পানি লিমিটেড (ডিপিডিসি)",
    shortRoleEn: "South & central Dhaka metropolitan area and Narayanganj",
    shortRoleBn:
      "ঢাকা দক্ষিণ ও মধ্যাঞ্চল এবং নারায়ণগঞ্জ এলাকায় বিদ্যুৎ বিতরণ",
    officialUrl: "https://dpdc.org.bd/",
    helpline: "16116",
    zones: [
      "North Zone (Central Dhaka)",
      "Central Zone",
      "South Zone (Narayanganj)",
    ],
    circles: [
      "Dhanmondi Circle",
      "Motijheel Circle",
      "Tejgaon Circle",
      "Narayanganj Circle",
    ],
    divisions: [
      "NOCS Dhanmondi",
      "NOCS Ramna",
      "NOCS Motijheel",
      "NOCS Lalbagh",
      "NOCS Azimpur",
      "NOCS Narayanganj East",
    ],
    districts: ["Dhaka (South & Central)", "Narayanganj"],
  },
  {
    code: "DESCO",
    nameEn: "Dhaka Electric Supply Company Ltd.",
    nameBn: "ঢাকা ইলেকট্রিক সাপ্লাই কোম্পানি লিমিটেড (ডেসকো)",
    shortRoleEn:
      "North Dhaka metropolitan area, Mirpur, Uttara, Gulshan & Tongi",
    shortRoleBn:
      "ঢাকা উত্তর, মিরপুর, উত্তরা, গুলশান ও টঙ্গী এলাকায় বিদ্যুৎ বিতরণ",
    officialUrl: "https://desco.gov.bd/",
    helpline: "16120",
    zones: ["Mirpur Zone", "Gulshan Zone", "Uttara Zone"],
    circles: ["Mirpur Circle", "Gulshan Circle", "Uttara & Tongi Circle"],
    divisions: [
      "S&D Mirpur",
      "S&D Pallabi",
      "S&D Gulshan",
      "S&D Baridhara",
      "S&D Uttara East",
      "S&D Tongi West",
    ],
    districts: ["Dhaka (North)", "Gazipur (Tongi)"],
  },
  {
    code: "WZPDCL",
    nameEn: "West Zone Power Distribution Company Ltd.",
    nameBn: "ওয়েস্ট জোন পাওয়ার ডিস্ট্রিবিউশন কোম্পানি লিমিটেড (ওজোপাডিকো)",
    shortRoleEn:
      "Urban distribution across Khulna, Barishal & Greater Faridpur",
    shortRoleBn:
      "খুলনা, বরিশাল ও বৃহত্তর ফরিদপুর অঞ্চলের শহরাঞ্চলে বিদ্যুৎ বিতরণ",
    officialUrl: "https://wzpdcl.gov.bd/",
    helpline: "16117",
    zones: ["Khulna Zone", "Barishal Zone", "Faridpur Zone"],
    circles: [
      "Khulna Circle",
      "Jashore Circle",
      "Barishal Circle",
      "Faridpur Circle",
    ],
    divisions: [
      "S&D-1 Khulna",
      "S&D-2 Khulna",
      "S&D Jashore",
      "S&D-1 Barishal",
      "S&D Faridpur",
      "S&D Kushtia",
    ],
    districts: [
      "Khulna",
      "Jashore",
      "Kushtia",
      "Satkhira",
      "Barishal",
      "Patuakhali",
      "Faridpur",
      "Gopalganj",
    ],
  },
  {
    code: "NESCO",
    nameEn: "Northern Electricity Supply Company PLC",
    nameBn: "নর্দান ইলেকট্রিসিটি সাপ্লাই কোম্পানি পিএলসি (নেসকো)",
    shortRoleEn: "Urban distribution across Rajshahi & Rangpur divisions",
    shortRoleBn: "রাজশাহী ও রংপুর বিভাগের শহরাঞ্চলে বিদ্যুৎ বিতরণ",
    officialUrl: "https://nesco.gov.bd/",
    helpline: "16603",
    zones: ["Rajshahi Zone", "Rangpur Zone"],
    circles: [
      "Rajshahi Circle",
      "Bogura Circle",
      "Pabna Circle",
      "Rangpur Circle",
      "Dinajpur Circle",
    ],
    divisions: [
      "S&D-1 Rajshahi",
      "S&D-2 Rajshahi",
      "S&D Bogura",
      "S&D Pabna",
      "S&D-1 Rangpur",
      "S&D Dinajpur",
    ],
    districts: [
      "Rajshahi",
      "Bogura",
      "Pabna",
      "Sirajganj",
      "Rangpur",
      "Dinajpur",
      "Thakurgaon",
    ],
  },
] as const;

export function searchDistributors(query: string): DistributionCompany[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...BANGLADESH_DISTRIBUTORS];

  return BANGLADESH_DISTRIBUTORS.filter((d) => {
    const haystack = [
      d.code,
      d.nameEn,
      d.nameBn,
      d.shortRoleEn,
      d.shortRoleBn,
      ...d.zones,
      ...d.circles,
      ...d.divisions,
      ...d.districts,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}
