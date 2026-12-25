import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "কাজের সময়" : "Work schedule") + " | GridWatch BD",
    description: bn
      ? "বিদ্যুতের সময়সূচি অনুযায়ী কাজের পরিকল্পনা করুন।"
      : "Plan tasks around scheduled interruptions.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
