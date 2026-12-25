import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "লগইন" : "Log in") + " | GridWatch BD",
    description: bn
      ? "আপনার সংরক্ষিত এলাকার তথ্য ও সতর্কতা দেখুন।"
      : "Access your saved areas and alerts.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
