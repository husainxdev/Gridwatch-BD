import {
  documentLocale,
  translate,
  type Locale,
  type Translate,
} from "./locale";

const digits = "০১২৩৪৫৬৭৮৯";
const banglaNumber = new Intl.NumberFormat("bn-BD");
const latinNumber = new Intl.NumberFormat("en-BD");
type Numerals = "bangla" | "latin";
let numeralStyle: Numerals = "bangla";
const numeralListeners = new Set<() => void>();

export function getNumeralStyle() {
  return numeralStyle;
}

export function subscribeNumerals(listener: () => void) {
  numeralListeners.add(listener);
  return () => {
    numeralListeners.delete(listener);
  };
}

export function setNumeralStyle(value: Numerals) {
  if (value === numeralStyle) return;
  numeralStyle = value;
  numeralListeners.forEach((listener) => listener());
}

export function formatNumber(value: number | null | undefined, fallback = "…") {
  return value == null
    ? fallback
    : (numeralStyle === "latin" ? latinNumber : banglaNumber).format(value);
}

export function banglaDigits(value: string) {
  return value.replace(/[0-9]/g, (digit) => digits[Number(digit)]);
}

export function displayDigits(value: string, style: Numerals = numeralStyle) {
  return style === "latin"
    ? value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    : banglaDigits(value);
}

/** Localize visible identifiers while preserving stored values and search inputs. */
export function placeLabel(
  value: string | null | undefined,
  locale: Locale = "bn",
  englishName?: string | null,
) {
  const name = value || englishName || "";
  if (locale === "en") {
    const ordinal = name.match(
      /^(?:ওয়ার্ড[\s-]+([০-৯0-9]+)|([০-৯0-9]+)\s+নম্বর ওয়ার্ড)$/,
    );
    if (ordinal)
      return translate(
        locale,
        "ওয়ার্ড {0}",
        translate(locale, ordinal[1] || ordinal[2]),
      );
    const preferred = englishName?.trim();
    return preferred && !/[\u0980-\u09ff]/.test(preferred)
      ? preferred
      : translate(locale, name);
  }
  return displayDigits(
    name.replace(
      /(?:\bward|ওয়ার্ড)[\s-]+([০-৯0-9]+)/gi,
      (_, ordinal: string) => "ওয়ার্ড " + ordinal,
    ),
  );
}

const labels: Record<string, string> = {
  all: "সব",
  open: "চলমান",
  completed: "সম্পূর্ণ",
  incomplete: "অসম্পূর্ণ",
  newest: "নতুন আগে",
  oldest: "পুরোনো আগে",
  name: "নাম",
  time: "সময়",
  search: "অনুসন্ধান",
  start: "শুরু",
  end: "শেষ",
  status: "অবস্থা",
  category: "বিভাগ",
  kind: "ধরন",
  office: "অফিস",
  location_id: "এলাকার পরিচয় নম্বর",
  sort: "ক্রম",
  verified: "যাচাইকৃত",
  unverified: "যাচাই বাকি",
  rejected: "প্রত্যাখ্যাত",
  pending: "পর্যালোচনাধীন",
  accepted: "গৃহীত",
  published: "প্রকাশিত",
  draft: "খসড়া",
  withdrawn: "প্রত্যাহৃত",
  archived: "আর্কাইভ করা হয়েছে",
  expired: "মেয়াদ শেষ",
  announced: "ঘোষিত",
  cancelled: "বাতিল",
  superseded: "প্রতিস্থাপিত",
  power_off: "বিদ্যুৎ নেই",
  power_back: "বিদ্যুৎ ফিরেছে",
  still_off: "এখনো বিদ্যুৎ আসেনি",
  division: "বিভাগ",
  district: "জেলা",
  upazila: "উপজেলা",
  union: "ইউনিয়ন",
  city_corporation: "সিটি কর্পোরেশন",
  ward: "ওয়ার্ড",
  village: "গ্রাম",
  neighborhood: "মহল্লা",
  municipality: "পৌরসভা",
  cantonment: "সেনানিবাস",
  feedback: "নোটিশে ভুলের রিপোর্ট",
  notice_revision: "নোটিশ সংশোধন",
  create: "তৈরি",
  duplicate: "খসড়া অনুলিপি",
  changes: "পরিবর্তন",
  before_edit: "সম্পাদনার আগের অবস্থা",
  edit: "সম্পাদনা",
  verify: "যাচাই",
  publish: "প্রকাশ",
  withdraw: "প্রত্যাহার",
  archive: "আর্কাইভ",
  cancel: "বাতিল",
  delete: "মুছে ফেলা",
  activate: "সক্রিয় করা",
  deactivate: "স্থগিত করা",
  moderate: "পর্যালোচনা",
  notices: "নোটিশ",
  schedules: "সময়সূচি",
  reports: "রিপোর্ট",
  locations: "এলাকা",
  users: "ব্যবহারকারী",
  outage_events: "বিভ্রাট",
  electricity_offices: "বিদ্যুৎ অফিস",
  feeder_mappings: "বিদ্যুৎ বিতরণ লাইনের আওতা",
};

export function uiLabel(value: string, t?: Translate) {
  return Object.hasOwn(labels, value)
    ? (t?.(labels[value]) ?? labels[value])
    : displayDigits(value);
}

const requestErrors: Record<number, string> = {
  400: "অনুরোধের তথ্য মিলিয়ে আবার চেষ্টা করুন।",
  401: "প্রবেশের তথ্য যাচাই করা যায়নি। আবার চেষ্টা করুন।",
  403: "এই কাজ করার অনুমতি নেই।",
  404: "অনুরোধ করা তথ্য পাওয়া যায়নি।",
  408: "সার্ভার থেকে উত্তর আসতে দেরি হচ্ছে। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।",
  409: "তথ্যে পরিবর্তন হয়েছে বা একই রেকর্ড আগে থেকেই আছে। হালনাগাদ করে আবার চেষ্টা করুন।",
  422: "দেওয়া তথ্য যাচাই করে আবার চেষ্টা করুন।",
  429: "অল্প সময়ে অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  500: "সার্ভারের সঙ্গে সংযোগ করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  502: "সার্ভারের সঙ্গে সংযোগ করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  503: "সেবাটি এখন সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  504: "সার্ভার থেকে উত্তর আসতে দেরি হচ্ছে। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।",
};

export function apiErrorLabel(status: number, detail: string) {
  const locale = documentLocale();
  if (/[\u0980-\u09ff]/.test(detail)) {
    if (locale === "bn") return banglaDigits(detail);
    const retry = detail.match(
      /আপনি ইতিমধ্যে রিপোর্ট করেছেন,\s*([০-৯0-9]+) মিনিট পরে আবার চেষ্টা করুন।/,
    );
    if (retry)
      return translate(
        locale,
        "আপনি ইতিমধ্যে রিপোর্ট করেছেন, {0} মিনিট পরে আবার চেষ্টা করুন।",
        translate(locale, retry[1]),
      );
    const localized = translate(locale, detail);
    if (!/[\u0980-\u09ff]/.test(localized)) return localized;
  }
  return translate(
    locale,
    requestErrors[status] ??
      "অনুরোধটি সম্পন্ন করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  );
}
