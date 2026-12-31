export type FormatLocale = "bn" | "en";

export const DHAKA_TIME_ZONE = "Asia/Dhaka";

function intlLocale(locale: FormatLocale, useBengaliNumerals = true): string {
  if (locale === "bn") {
    return useBengaliNumerals ? "bn-BD" : "en-US";
  }
  return "en-US";
}

export function formatNumber(
  value: number | null | undefined,
  locale: FormatLocale,
  options?: {
    maximumFractionDigits?: number;
    minimumFractionDigits?: number;
    useBengaliNumerals?: boolean;
  },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return new Intl.NumberFormat(
    intlLocale(locale, options?.useBengaliNumerals ?? true),
    {
      maximumFractionDigits: options?.maximumFractionDigits ?? 0,
      minimumFractionDigits: options?.minimumFractionDigits ?? 0,
    },
  ).format(value);
}

export function formatMw(
  value: number | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const num = formatNumber(value, locale, {
    maximumFractionDigits: 0,
    useBengaliNumerals,
  });
  return locale === "bn" ? `${num} মেগাওয়াট` : `${num} MW`;
}

export function formatGwh(
  value: number | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const num = formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    useBengaliNumerals,
  });
  return locale === "bn" ? `${num} গিগাওয়াট-ঘণ্টা` : `${num} GWh`;
}

export function formatPercent(
  value: number | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const num = formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    useBengaliNumerals,
  });
  return `${num}%`;
}

export function formatDeltaMw(
  delta: number | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return "—";
  }
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  const abs = formatNumber(Math.abs(delta), locale, {
    maximumFractionDigits: 0,
    useBengaliNumerals,
  });
  return locale === "bn" ? `${sign}${abs} মেগাওয়াট` : `${sign}${abs} MW`;
}

export function formatBstTime(
  iso: string | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale, useBengaliNumerals), {
    timeZone: DHAKA_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatBstDateTime(
  iso: string | null | undefined,
  locale: FormatLocale,
  useBengaliNumerals = true,
): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat(
    intlLocale(locale, useBengaliNumerals),
    {
      timeZone: DHAKA_TIME_ZONE,
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
  ).format(date);
  return locale === "bn" ? `${formatted} বাংলাদেশ সময়` : `${formatted} BST`;
}

/**
 * Formats numbers strictly as clean ASCII for CSV / JSON researcher exports.
 */
export function formatCsvNumber(
  value: number | null | undefined,
  decimals = 2,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals);
}
