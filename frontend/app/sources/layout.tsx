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
          "Electricity Information Sources | GridWatch BD",
          "Find the original electricity notice publishers and see how GridWatch BD identifies and verifies its sources.",
        ]
      : [
          "বিদ্যুৎ তথ্যের উৎস | GridWatch BD",
          "বিদ্যুৎ নোটিশের মূল প্রকাশক ও উৎসের লিংক দেখুন এবং GridWatch BD কীভাবে তথ্য যাচাই করে জানুন।",
        ];
  return {
    title,
    description,
    robots: defaultRobots,
    alternates: pageAlternates("/sources"),
    ...shareMetadata(locale, title, description, "/sources"),
  };
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
