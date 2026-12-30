import { getSiteLocale, shareMetadata } from "./site-metadata";
import type { Metadata } from "next";
import { HomeOverview } from "../src/verdict/HomeOverview";

type HomeProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

function isSample(preview?: string | string[]) {
  return (
    preview === "sample" ||
    (preview !== "live" && process.env.GRIDWATCH_REFERENCE_PREVIEW === "1")
  );
}
export async function generateMetadata({
  searchParams,
}: HomeProps): Promise<Metadata> {
  const { preview } = await searchParams;
  const alternates = {
    canonical: "/",
    languages: {
      "bn-BD": "/",
      en: "/",
      "x-default": "/",
    },
  };
  if (!isSample(preview)) return { alternates };
  const locale = await getSiteLocale();
  const title =
    locale === "en"
      ? "Sample preview | GridWatch BD"
      : "নমুনা প্রিভিউ | GridWatch BD";
  const description =
    locale === "en"
      ? "Illustrative sample only. This page does not show live power data."
      : "এই পাতায় শুধু নমুনা দেখানো হচ্ছে। এটি লাইভ বিদ্যুৎ তথ্য নয়।";
  return {
    alternates,
    title,
    description,
    robots: { index: false, follow: true },
    ...shareMetadata(locale, title, description, "/?preview=sample"),
  };
}

export default async function Page({ searchParams }: HomeProps) {
  const samplePreview = isSample((await searchParams).preview);
  return (
    <HomeOverview samplePreview={samplePreview} initialTime={Date.now()} />
  );
}
