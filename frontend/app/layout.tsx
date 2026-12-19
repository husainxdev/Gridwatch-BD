import type { Metadata } from "next";
import { translate } from "../src/locale";
import { getSiteLocale, shareMetadata, siteOrigin } from "./site-metadata";
import type { ReactNode } from "react";
import Providers from "./providers";
import "@fontsource/anek-bangla/bengali-800.css";
import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-500.css";
import "@fontsource/hind-siliguri/bengali-700.css";
import "../src/design-tokens.css";
import "../src/styles.css";
import "../src/final-theme.css";
import "../src/reference-palette.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getSiteLocale();
  const title =
    locale === "en"
      ? "GridWatch BD | Local Power Updates"
      : "GridWatch BD | এলাকার বিদ্যুৎ আপডেট";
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
          <svg
            className="keane-bridge-glow"
            viewBox="0 0 960 160"
            fill="none"
            focusable="false"
          >
            <path className="keane-bridge-river" d="M15 146h930M110 154h730" />
            <path
              className="keane-bridge-span"
              d="M24 117h912M46 111h868M70 111l80-14Q480-67 810 97l80 14M150 97v19m55-44v44m55-64v64m55-79v79m55-89v89m55-96v96m55-98v98m55-96v96m55-89v89m55-79v79m55-64v64m55-44v44m55-19v19M150 97l55 19 55-64 55 64 55-89 55 89 55-98 55 98 55-89 55 89 55-64 55 64 55-19M163 118v24m12-24v24m610-24v24m12-24v24"
            />
            <path
              className="keane-bridge-lamps"
              d="M128 108h704"
              pathLength="110"
            />
          </svg>
        </div>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
