import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "অ্যাকাউন্ট খুলুন" : "Register") + " | GridWatch BD",
    description: bn
      ? "এলাকা সংরক্ষণ ও সতর্কতা পেতে নিবন্ধন করুন।"
      : "Register for local alerts.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
