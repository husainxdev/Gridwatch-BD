import villageIndex from "./nearby-evidence/sylhet-village-index.json";
import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-metadata";

const PUBLIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "hourly", priority: 1.0 },
  { path: "/notices", changeFrequency: "hourly", priority: 0.9 },
  { path: "/areas", changeFrequency: "daily", priority: 0.85 },
  { path: "/sources", changeFrequency: "weekly", priority: 0.7 },
  { path: "/tools", changeFrequency: "weekly", priority: 0.7 },
  { path: "/weather", changeFrequency: "hourly", priority: 0.65 },
  { path: "/services", changeFrequency: "monthly", priority: 0.65 },
  { path: "/national-electricity", changeFrequency: "daily", priority: 0.6 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.5 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PUBLIC_ROUTES.map(({ path, changeFrequency, priority }) => ({
      url: new URL(path, siteOrigin).href,
      changeFrequency,
      priority,
    })),
    ...villageIndex.list.map(([id]) => ({
      url: new URL("/villages/" + encodeURIComponent(String(id)), siteOrigin)
        .href,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];
}
