import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title: (bn ? "নতুন পাসওয়ার্ড" : "Reset password") + " | GridWatch BD",
    description: bn ? "আপনার নতুন পাসওয়ার্ড দিন।" : "Choose a new password.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
