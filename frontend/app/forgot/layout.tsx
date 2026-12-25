import { getSiteLocale } from "../site-metadata";
export async function generateMetadata() {
  const bn = (await getSiteLocale()) === "bn";
  return {
    title:
      (bn ? "পাসওয়ার্ড ভুলে গেছেন" : "Forgot password") + " | GridWatch BD",
    description: bn
      ? "পাসওয়ার্ড বদলানোর লিংক নিন।"
      : "Request a password reset link.",
    robots: { index: false, follow: false },
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
