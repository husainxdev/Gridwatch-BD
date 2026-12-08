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
    theme_color: "#1b4d3e",
    background_color: "#fafaf5",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      {
        src: "/app-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
