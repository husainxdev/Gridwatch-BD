import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/notices", "/sources", "/help", "/privacy"].map((path) => ({
    url: new URL(path, siteOrigin).href,
  }));
}
