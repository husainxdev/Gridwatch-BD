import type { Metadata } from "next";
import { cookies } from "next/headers";
import { languagePreference, supportedLocale, translate } from "../src/locale";
import type { ReactNode } from "react";
import Providers from "./providers";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-bengali/600.css";
import "@fontsource/noto-sans-bengali/700.css";
import "../src/design-tokens.css";
import "../src/styles.css";

async function requestLanguage() {
  return supportedLocale((await cookies()).get(languagePreference)?.value);
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLanguage();
  return {
    title:
      locale === "en"
        ? "GridWatch BD | Local Power Updates"
        : "GridWatch BD | এলাকার বিদ্যুৎ আপডেট",
    description: translate(
      locale,
      "আপনার এলাকার ঘোষিত বিদ্যুৎ বন্ধের সময়সূচি ও মূল নোটিশ দেখুন, নিজের সংযোগের খবর জানান এবং কাজের সময় মিলিয়ে নিন।",
    ),
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await requestLanguage();
  return (
    <html lang={locale} data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{const root=document.documentElement;const size=localStorage.getItem("gridwatch-font-size");if(size==="large"||size==="larger")root.dataset.fontSize=size;if(localStorage.getItem("gridwatch-low-data")==="1")root.dataset.lowData="true"}catch{}',
          }}
        />
      </head>
      <body>
        <Providers initialLocale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
