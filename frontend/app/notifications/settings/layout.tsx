import { getSiteLocale } from "../../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "সতর্কতার সেটিংস" : "Alert settings") + " | GridWatch BD",
    description: bn
      ? "কীভাবে সতর্কতা পাবেন ঠিক করুন।"
      : "Manage your alert preferences.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
