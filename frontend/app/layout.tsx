import type { Metadata, Viewport } from "next";
import { translate } from "../src/locale";
import {
  defaultRobots,
  getSiteLocale,
  shareMetadata,
  siteOrigin,
} from "./site-metadata";
import type { ReactNode } from "react";
import Providers from "./providers";
import "@fontsource/anek-bangla/bengali-800.css";
import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-500.css";
import "@fontsource/hind-siliguri/bengali-700.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";
import "@fontsource/noto-sans-bengali/bengali-500.css";
import "@fontsource/noto-sans-bengali/bengali-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-700.css";
import "../src/design-tokens.css";
import "../src/styles.css";
import "../src/final-theme.css";
import "../src/footer-polish.css";
import "../src/hero-polish.css";
import "../src/light-backdrop.css";
import "../src/mobile-home.css";
import "../src/area-first.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1854c9" },
    { media: "(prefers-color-scheme: dark)", color: "#09152c" },
  ],
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": `${siteOrigin}/#webapp`,
      name: "GridWatch BD",
      alternateName: "গ্রিডওয়াচ বিডি",
      url: siteOrigin,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web",
      inLanguage: ["bn-BD", "en"],
      isAccessibleForFree: true,
      areaServed: {
        "@type": "Country",
        name: "Bangladesh",
      },
      description:
        "Bilingual civic web application tracking announced electricity interruption notices, verified utility sources, community power connection reports in Sylhet, and Bangladesh national electricity indicators.",
    },
    {
      "@type": "Dataset",
      "@id": `${siteOrigin}/#dataset`,
      name: "GridWatch BD — Bangladesh Electricity Grid Notices & Power Telemetry",
      url: siteOrigin,
      inLanguage: ["bn-BD", "en"],
      isAccessibleForFree: true,
      description:
        "Structured public directory of announced electricity interruption schedules, original utility notice sources, community connection reports for Sylhet, and national Bangladesh electricity access and per-capita consumption series.",
      spatialCoverage: {
        "@type": "Place",
        name: "Sylhet, Bangladesh",
      },
      creator: {
        "@type": "Organization",
        name: "GridWatch BD",
        url: siteOrigin,
      },
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${siteOrigin}/national-electricity`,
        },
      ],
    },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getSiteLocale();
  const titleBn = "GridWatch BD | এলাকার বিদ্যুৎ আপডেট";
  const titleEn = "GridWatch BD | Local Power Updates";
  const descriptionBn =
    "আপনার এলাকার ঘোষিত বিদ্যুৎ বন্ধের সময়সূচি ও মূল নোটিশ দেখুন, নিজের সংযোগের খবর জানান এবং কাজের সময় মিলিয়ে নিন।";
  const descriptionEn = translate("en", descriptionBn);
  const title = locale === "en" ? titleEn : titleBn;
  const description = locale === "en" ? descriptionEn : descriptionBn;
  const ogTitle =
    locale === "en"
      ? `${titleEn} · সিলেটের বিদ্যুৎ নোটিশ ও আপডেট`
      : `${titleBn} · Sylhet Power Notices & Outage Updates`;
  const ogDescription =
    locale === "en"
      ? `${descriptionEn} (${descriptionBn})`
      : `${descriptionBn} (${descriptionEn})`;

  return {
    metadataBase: new URL(siteOrigin),
    applicationName: "GridWatch BD",
    icons: { apple: "/app-icon-192.png" },
    title,
    description,
    robots: defaultRobots,
    alternates: {
      canonical: "/",
      languages: {
        "bn-BD": "/",
        en: "/",
        "x-default": "/",
      },
    },
    ...shareMetadata(locale, ogTitle, ogDescription, "/"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getSiteLocale();
  return (
    <html lang={locale} data-theme="light" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
              const root = document.documentElement;
              if(localStorage.getItem("gw_v2_theme")==="dark") root.dataset.theme="dark";
              const size = localStorage.getItem("gridwatch-font-size");
              if (size === "large" || size === "larger") root.dataset.fontSize = size;
              if (localStorage.getItem("gridwatch-low-data") === "1" ||
                  (localStorage.getItem("gridwatch-low-data") === null && navigator.connection?.saveData)) {
                root.dataset.lowData = "true";
              }
            } catch {}`,
          }}
        />
      </head>
      <body>
        <div className="site-backdrop" aria-hidden="true">
          <div className="mist-shimmer" />
        </div>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
