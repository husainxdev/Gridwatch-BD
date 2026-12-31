import type { MetadataRoute } from "next";
import { cookies } from "next/headers";
import { languagePreference, supportedLocale, translate } from "../src/locale";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = supportedLocale(
    (await cookies()).get(languagePreference)?.value,
  );
  return {
    name: translate(locale, "GridWatch BD — বিদ্যুতের খবর"),
    short_name: "GridWatch BD",
    description: translate(
      locale,
      "এলাকার ঘোষিত সময়সূচি ও আপনার দিনের পরিকল্পনা।",
    ),
    lang: locale,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#1854c9",
    background_color: "#f3f7ff",
    shortcuts: [
      {
        name: locale === "en" ? "Find an area" : "এলাকা খুঁজুন",
        url: "/areas",
      },
      {
        name: locale === "en" ? "Power notices" : "বিদ্যুৎ নোটিশ",
        url: "/notices",
      },
      {
        name: locale === "en" ? "Sylhet weather" : "সিলেটের আবহাওয়া",
        url: "/weather",
      },
    ],
    icons: [
      {
        src: "/app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/app-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
