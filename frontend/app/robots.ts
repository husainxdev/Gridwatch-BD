import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/design-preview"],
    },
    host: siteOrigin,
    sitemap: new URL("/sitemap.xml", siteOrigin).href,
  };
}
