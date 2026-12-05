import type { MetadataRoute } from "next";

/** This tool is private: tell every crawler to stay out. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
