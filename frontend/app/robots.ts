import type { MetadataRoute } from "next";
import { siteOrigin } from "./site-metadata";

export default function robots(): MetadataRoute.Robots {
  const isPreview =
    process.env.VERCEL === "1" &&
    Boolean(process.env.VERCEL_ENV) &&
    process.env.VERCEL_ENV !== "production";

  if (isPreview) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin",
        "/dashboard",
        "/activities",
        "/history",
        "/notifications",
        "/login",
        "/register",
        "/forgot",
        "/reset",
        "/design-preview",
      ],
    },
    host: siteOrigin,
    sitemap: new URL("/sitemap.xml", siteOrigin).href,
  };
}
