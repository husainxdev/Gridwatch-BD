import { getSiteLocale } from "../../../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "নোটিশের বিস্তারিত" : "Alert details") + " | GridWatch BD",
    description: bn
      ? "সতর্কতার সঙ্গে যুক্ত নোটিশ দেখুন।"
      : "View the notice behind an alert.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
