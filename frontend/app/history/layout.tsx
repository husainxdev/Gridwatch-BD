import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "ইতিহাস" : "History") + " | GridWatch BD",
    description: bn
      ? "আগের বিদ্যুৎ বিভ্রাট ও রিপোর্ট দেখুন।"
      : "Review previous interruptions.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
