import type { Metadata } from "next";
import { cookies } from "next/headers";
import { languagePreference, supportedLocale } from "../src/locale";

export const siteOrigin = "https://gridwatch-bd.vercel.app";

export function isPreviewDeployment(): boolean {
  return (
    process.env.VERCEL === "1" &&
    Boolean(process.env.VERCEL_ENV) &&
    process.env.VERCEL_ENV !== "production"
  );
}

export const defaultRobots: NonNullable<Metadata["robots"]> =
  isPreviewDeployment()
    ? {
        index: false,
        follow: false,
        googleBot: {
          index: false,
          follow: false,
        },
      }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
        },
      };

export function pageAlternates(
  path: string,
): NonNullable<Metadata["alternates"]> {
  const canonical = path === "/" ? "/" : path;
  return {
    canonical,
    languages: {
      "bn-BD": canonical,
      en: canonical,
      "x-default": canonical,
    },
  };
}

export async function getSiteLocale() {
  return supportedLocale((await cookies()).get(languagePreference)?.value);
}

export function shareMetadata(
  locale: "bn" | "en",
  title: string,
  description: string,
  path: string,
): Pick<Metadata, "openGraph" | "twitter"> {
  const imageAlt =
    locale === "en"
      ? "GridWatch BD — Sylhet Electricity Notices & Local Power Updates (সিলেটের বিদ্যুৎ আপডেট)"
      : "GridWatch BD — সিলেটের বিদ্যুৎ নোটিশ ও সংযোগ আপডেট (Sylhet Local Power Updates)";
  return {
    openGraph: {
      type: "website",
      siteName: "GridWatch BD",
      locale: locale === "en" ? "en_US" : "bn_BD",
      alternateLocale: locale === "en" ? ["bn_BD"] : ["en_US"],
      url: new URL(path, siteOrigin),
      title,
      description,
      images: [
        {
          url: new URL("/share-image", siteOrigin),
          width: 1200,
          height: 630,
          alt: imageAlt,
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
    robots: defaultRobots,
    alternates: pageAlternates(path),
    ...shareMetadata(locale, title, description, path),
  };
}
