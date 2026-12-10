import { readFileSync } from "fs";
import path from "path";
import type { MetadataRoute } from "next";
import {
  getAllProductSkus,
  getAllSectionSlugs,
  getLatestProductsUpdatedAt,
  getProductLastModifiedBySku,
  getSectionLastModifiedBySlug,
} from "@/lib/data";
import { newsPath } from "@/lib/news/slug";
import { listIndexableSeoLandings } from "@/lib/seo-landings";
import type { NewsItem } from "@/lib/types";

function getSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.SITE_URL?.trim() || "https://teling.by";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://teling.by";
  }
}

function readPublishedNewsSync(): NewsItem[] {
  try {
    const raw = readFileSync(path.join(process.cwd(), "data", "news.json"), "utf-8");
    const items = JSON.parse(raw) as NewsItem[];
    if (!Array.isArray(items)) return [];
    return items.filter((item) => item.status === "published" && item.slug);
  } catch {
    return [];
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteOrigin();
  const fallbackDate = getLatestProductsUpdatedAt() ?? new Date();
  const productLastModifiedMap = getProductLastModifiedBySku();
  const sectionLastModifiedMap = getSectionLastModifiedBySlug();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: fallbackDate, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/catalog`, lastModified: fallbackDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/news`, lastModified: fallbackDate, changeFrequency: "daily", priority: 0.6 },
    {
      url: `${origin}/sistema-navigator`,
      lastModified: fallbackDate,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = getAllSectionSlugs().map((slug) => ({
    url: `${origin}/catalog/${encodeURIComponent(slug)}`,
    lastModified: sectionLastModifiedMap.get(slug) ?? fallbackDate,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const seoLandingRoutes: MetadataRoute.Sitemap = listIndexableSeoLandings().map(
    (landing) => ({
      url: `${origin}${landing.href}`,
      lastModified: sectionLastModifiedMap.get(landing.categorySlug) ?? fallbackDate,
      changeFrequency: "daily" as const,
      priority: 0.75,
    })
  );

  const productRoutes: MetadataRoute.Sitemap = getAllProductSkus().map((sku) => ({
    url: `${origin}/product/${encodeURIComponent(sku)}`,
    lastModified: productLastModifiedMap.get(sku) ?? fallbackDate,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const newsRoutes: MetadataRoute.Sitemap = readPublishedNewsSync().map((item) => ({
    url: `${origin}${newsPath(item)}`,
    lastModified: item.updatedAt ? new Date(item.updatedAt) : fallbackDate,
    changeFrequency: "weekly" as const,
    priority: 0.55,
  }));

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...seoLandingRoutes,
    ...productRoutes,
    ...newsRoutes,
  ];
}
