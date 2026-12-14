import type { Metadata } from "next";
import { cookies } from "next/headers";
import { languagePreference, supportedLocale } from "../src/locale";

export const siteOrigin = "https://gridwatch-bd.vercel.app";

export async function getSiteLocale() {
  return supportedLocale((await cookies()).get(languagePreference)?.value);
}

export function shareMetadata(
  locale: "bn" | "en",
  title: string,
  description: string,
  path: string,
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      siteName: "GridWatch BD",
      locale: locale === "en" ? "en_US" : "bn_BD",
      url: new URL(path, siteOrigin),
      title,
      description,
      images: [
        {
          url: new URL("/share-image", siteOrigin),
          width: 1200,
          height: 630,
          alt: "GridWatch BD",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [new URL("/share-image", siteOrigin)],
    },
  };
}

export async function publicMetadata(
  path: string,
  bn: [string, string],
  en: [string, string],
): Promise<Metadata> {
  const locale = await getSiteLocale();
  const [name, description] = locale === "en" ? en : bn;
  const title = name + " | GridWatch BD";
  return {
    title,
    description,
    alternates: { canonical: path },
    ...shareMetadata(locale, title, description, path),
  };
}
