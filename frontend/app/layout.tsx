import type { Metadata } from "next";
import { translate } from "../src/locale";
import { getSiteLocale, shareMetadata, siteOrigin } from "./site-metadata";
import type { ReactNode } from "react";
import Providers from "./providers";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "../src/design-tokens.css";
import "../src/styles.css";
import "../src/antigravity.css";
import "../src/glass-3d.css";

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
              const size = localStorage.getItem("gridwatch-font-size");
              if (size === "large" || size === "larger") root.dataset.fontSize = size;
              if (localStorage.getItem("gridwatch-low-data") === "1") {
                root.dataset.lowData = "true";
              } else if (location.pathname === "/" && !navigator.connection?.saveData) {
                const photo = document.createElement("link");
                photo.rel = "preload";
                photo.as = "image";
                photo.fetchPriority = "high";
                photo.href = matchMedia("(max-width: 600px)").matches
                  ? "/_next/image?url=%2Fgridwatch-neighborhood.webp&w=640&q=75"
                  : "/gridwatch-neighborhood.webp";
                document.head.appendChild(photo);
              }
            } catch {}`,
          }}
        />
      </head>
      <body>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
