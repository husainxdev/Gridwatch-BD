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
  ].map((path) => ({
    url: new URL(path, siteOrigin).href,
  }));
}
