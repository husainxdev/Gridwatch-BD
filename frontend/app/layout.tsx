import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-500.css";
import "@fontsource/hind-siliguri/bengali-700.css";
import "@fontsource/anek-bangla/bengali-800.css";
import type { Metadata } from "next";
import { translate } from "../src/locale";
import { getSiteLocale, shareMetadata, siteOrigin } from "./site-metadata";
import type { ReactNode } from "react";
import Providers from "./providers";
import "../src/design-tokens.css";
import "../src/styles.css";
import "../src/liquid-glass.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getSiteLocale();
  const title =
    locale === "en"
      ? "GridWatch BD | Sylhet Power Status"
      : "GridWatch BD | সিলেটের বিদ্যুৎ পরিস্থিতি";
  const description = translate(
    locale,
    "আপনার এলাকার ঘোষিত বিদ্যুৎ বন্ধের সময়সূচি ও মূল নোটিশ দেখুন, নিজের সংযোগের খবর জানান এবং কাজের সময় মিলিয়ে নিন।",
  );

  return {
    metadataBase: new URL(siteOrigin),
    title,
    description,
    ...shareMetadata(locale, title, description, "/"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getSiteLocale();
  return (
    <html
      lang={locale}
      data-theme="light"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
              const root = document.documentElement;
              const savedTheme = localStorage.getItem("gridwatch-theme");
              if (savedTheme === "dark" || savedTheme === "light") {
                root.dataset.theme = savedTheme;
              }
              if (localStorage.getItem("gridwatch-lite") === "1" || localStorage.getItem("gridwatch-low-data") === "1") {
                root.dataset.lite = "true";
              }
            } catch {}`,
          }}
        />
      </head>
      <body>
        <noscript>
          {locale === "bn"
            ? "এলাকা খুঁজতে ও রিপোর্ট দিতে জাভাস্ক্রিপ্ট চালু করুন। জরুরি নম্বর নিচে আছে।"
            : "Enable JavaScript to search or report. Emergency contacts are below."}
        </noscript>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
