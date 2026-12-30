import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  defaultRobots,
  getSiteLocale,
  pageAlternates,
  shareMetadata,
} from "../site-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getSiteLocale();
  const [title, description] =
    locale === "en"
      ? [
          "Power Interruption Notices | GridWatch BD",
          "Find published local power interruption notices, announced schedules, and links to the original sources.",
        ]
      : [
          "বিদ্যুৎ বন্ধের নোটিশ ও সময়সূচি | GridWatch BD",
          "এলাকা অনুযায়ী প্রকাশিত বিদ্যুৎ বন্ধের নোটিশ, ঘোষিত সময়সূচি ও মূল উৎসের লিংক দেখুন।",
        ];
  return {
    title,
    description,
    robots: defaultRobots,
    alternates: pageAlternates("/notices"),
    ...shareMetadata(locale, title, description, "/notices"),
  };
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
