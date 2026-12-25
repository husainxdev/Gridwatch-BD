import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "ড্যাশবোর্ড" : "Dashboard") + " | GridWatch BD",
    description: bn
      ? "আপনার এলাকার সাম্প্রতিক বিদ্যুৎ পরিস্থিতি দেখুন।"
      : "View your local power updates.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
