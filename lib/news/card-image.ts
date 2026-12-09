import type { NewsItem } from "@/lib/types";

/** Prefer stored hero image; otherwise first <img> from mirrored body HTML. */
export function getNewsCardImage(item: Pick<NewsItem, "imageUrl" | "bodyHtml">): string | null {
  const hero = item.imageUrl?.trim();
  if (hero) return hero;

  const html = item.bodyHtml || "";
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  const src = match?.[1]?.trim();
  return src || null;
}
