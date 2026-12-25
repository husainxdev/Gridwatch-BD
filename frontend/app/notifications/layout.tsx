import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "সতর্কতা" : "Alerts") + " | GridWatch BD",
    description: bn
      ? "আপনার এলাকার সর্বশেষ সতর্কতা দেখুন।"
      : "Read your latest alerts.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
