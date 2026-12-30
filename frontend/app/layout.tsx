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
