import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "প্রশাসন" : "Administration") + " | GridWatch BD",
    description: bn
      ? "নোটিশ ও রিপোর্ট পরিচালনা করুন।"
      : "Manage notices and reports.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
