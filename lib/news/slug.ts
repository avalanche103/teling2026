import { slugify } from "@/lib/slugify";
import type { NewsItem } from "@/lib/types";

export function buildNewsSlug(brand: string, title: string, id: string): string {
  const base = slugify(`${brand}-${title}`.slice(0, 120)) || "news";
  const short = id.replace(/^news_/, "").slice(-8);
  return `${base}-${short}`.replace(/-+/g, "-");
}

export function ensureUniqueSlug(desired: string, items: NewsItem[], exceptId?: string): string {
  const taken = new Set(
    items.filter((i) => i.id !== exceptId && i.slug).map((i) => i.slug)
  );
  if (!taken.has(desired)) return desired;
  let n = 2;
  while (taken.has(`${desired}-${n}`)) n += 1;
  return `${desired}-${n}`;
}

export function newsPath(item: Pick<NewsItem, "slug">): string {
  return `/news/${encodeURIComponent(item.slug)}`;
}
