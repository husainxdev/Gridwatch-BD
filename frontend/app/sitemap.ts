import villageIndex from "./nearby-evidence/sylhet-village-index.json";
import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/notices",
    "/sources",
    "/help",
    "/privacy",
    "/areas",
    "/tools",
    "/weather",
    "/services",
    ...villageIndex.list.map(
      ([id]) => "/villages/" + encodeURIComponent(String(id)),
    ),
  ].map((path) => ({
    url: new URL(path, siteOrigin).href,
  }));
}
