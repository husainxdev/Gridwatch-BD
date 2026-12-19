import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getSiteLocale } from "../site-metadata";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title:
      (await getSiteLocale()) === "bn"
        ? "লগইন | GridWatch BD"
        : "Log in | GridWatch BD",
  };
}

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
