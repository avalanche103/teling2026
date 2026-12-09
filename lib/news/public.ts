import type { NewsItem } from "@/lib/types";
import { formatNewsDate } from "./format";
import { getNewsItemBySlug, listNewsItems } from "./store";
import { newsPath } from "./slug";

export async function getPublishedNews(options?: {
  limit?: number;
}): Promise<NewsItem[]> {
  const items = await listNewsItems("published");
  const limit = options?.limit;
  if (typeof limit === "number" && limit > 0) {
    return items.slice(0, limit);
  }
  return items;
}

export async function getPublishedNewsBySlug(slug: string): Promise<NewsItem | null> {
  const item = await getNewsItemBySlug(slug);
  if (!item || item.status !== "published") return null;
  return item;
}

export { formatNewsDate, newsPath };
