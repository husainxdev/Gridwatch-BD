import type { Metadata } from "next";
import { getSiteLocale, shareMetadata } from "../site-metadata";
import { getGridHistory, getGridLatest } from "../../src/lib/cache/ingest";
import { GridAnalyticsDashboard } from "../../src/features/grid-dashboard/GridAnalyticsDashboard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getSiteLocale();
  const title =
    locale === "en"
      ? "National Grid Telemetry | GridWatch BD"
      : "জাতীয় গ্রিড টেলিমেট্রি | GridWatch BD";
  const description =
    locale === "en"
      ? "Live Bangladesh electricity generation, fuel mix, cross-border imports, substation demand, load-shedding, and statistical anomaly tracking."
      : "বাংলাদেশের লাইভ বিদ্যুৎ উৎপাদন, জ্বালানি মিশ্রণ, আন্তঃসীমান্ত আমদানি, সাবস্টেশন চাহিদা, লোড-শেডিং এবং অ্যানোমালি বিশ্লেষণ।";

  return {
    title,
    description,
    alternates: {
      canonical: "/grid",
      languages: {
        "bn-BD": "/grid",
        en: "/grid",
        "x-default": "/grid",
      },
    },
    ...shareMetadata(locale, title, description, "/grid"),
  };
}

export default async function GridTelemetryPage() {
  const locale = await getSiteLocale();
  const [initialLatest, initialHistory] = await Promise.all([
    getGridLatest(),
    getGridHistory(48),
  ]);

  return (
    <GridAnalyticsDashboard
      initialLocale={locale}
      initialLatest={initialLatest}
      initialHistory={initialHistory}
    />
  );
}
