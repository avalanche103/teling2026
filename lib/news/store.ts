import { promises as fs } from "fs";
import type { NewsItem, NewsItemStatus, NewsSource } from "@/lib/types";
import { NEWS_ITEMS_FILE, NEWS_SOURCES_FILE } from "./paths";
import { newNewsId, normalizeNewsUrl } from "./normalize";
import { buildNewsSlug, ensureUniqueSlug } from "./slug";

async function ensureJsonFile(filePath: string, fallback: string): Promise<void> {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, fallback, "utf-8");
  }
}

export async function readNewsSources(): Promise<NewsSource[]> {
  await ensureJsonFile(NEWS_SOURCES_FILE, "[]\n");
  try {
    const raw = await fs.readFile(NEWS_SOURCES_FILE, "utf-8");
    const parsed = JSON.parse(raw) as NewsSource[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeNewsSources(sources: NewsSource[]): Promise<void> {
  await fs.writeFile(NEWS_SOURCES_FILE, `${JSON.stringify(sources, null, 2)}\n`, "utf-8");
}

function migrateNewsItem(item: NewsItem, all: NewsItem[]): NewsItem {
  if (item.slug?.trim()) return item;
  const desired = buildNewsSlug(item.brand || "news", item.title || "item", item.id);
  return {
    ...item,
    slug: ensureUniqueSlug(desired, all, item.id),
  };
}

export async function readNewsItems(): Promise<NewsItem[]> {
  await ensureJsonFile(NEWS_ITEMS_FILE, "[]\n");
  try {
    const raw = await fs.readFile(NEWS_ITEMS_FILE, "utf-8");
    const parsed = JSON.parse(raw) as NewsItem[];
    if (!Array.isArray(parsed)) return [];
    let changed = false;
    const migrated = parsed.map((item) => {
      const next = migrateNewsItem(item, parsed);
      if (!item.slug?.trim()) changed = true;
      return next;
    });
    // Resolve slug collisions after bulk migrate
    const seen = new Set<string>();
    for (let i = 0; i < migrated.length; i += 1) {
      let slug = migrated[i].slug;
      if (!slug) {
        slug = buildNewsSlug(migrated[i].brand, migrated[i].title, migrated[i].id);
        changed = true;
      }
      if (seen.has(slug)) {
        slug = ensureUniqueSlug(slug, migrated, migrated[i].id);
        changed = true;
      }
      if (migrated[i].slug !== slug) {
        migrated[i] = { ...migrated[i], slug };
        changed = true;
      }
      seen.add(slug);
    }
    if (changed) {
      await writeNewsItems(migrated);
    }
    return migrated;
  } catch {
    return [];
  }
}

export async function writeNewsItems(items: NewsItem[]): Promise<void> {
  await fs.writeFile(NEWS_ITEMS_FILE, `${JSON.stringify(items, null, 2)}\n`, "utf-8");
}

export async function getNewsSource(id: string): Promise<NewsSource | null> {
  const sources = await readNewsSources();
  return sources.find((s) => s.id === id) || null;
}

export async function upsertNewsSource(
  input: Partial<NewsSource> & Pick<NewsSource, "brand" | "type">
): Promise<NewsSource> {
  const sources = await readNewsSources();
  const id = input.id?.trim() || newNewsId("src");

  const existingIndex = sources.findIndex((s) => s.id === id);
  const next: NewsSource = {
    id,
    brand: input.brand.trim(),
    type: input.type,
    enabled: input.enabled ?? true,
    feedUrl: input.feedUrl?.trim() || undefined,
    listUrl: input.listUrl?.trim() || undefined,
    listUrls: Array.isArray(input.listUrls)
      ? input.listUrls.map((u) => String(u).trim()).filter(Boolean)
      : undefined,
    baseUrl: input.baseUrl?.trim() || undefined,
    selectors: input.selectors,
    lastFetchedAt:
      existingIndex >= 0 ? sources[existingIndex].lastFetchedAt ?? null : null,
    lastError: existingIndex >= 0 ? sources[existingIndex].lastError ?? null : null,
  };

  if (existingIndex >= 0) {
    sources[existingIndex] = {
      ...sources[existingIndex],
      ...next,
      lastFetchedAt: sources[existingIndex].lastFetchedAt ?? null,
      lastError: sources[existingIndex].lastError ?? null,
    };
  } else {
    sources.push(next);
  }

  await writeNewsSources(sources);
  return sources.find((s) => s.id === id)!;
}

export async function patchNewsSource(
  id: string,
  patch: Partial<NewsSource>
): Promise<NewsSource | null> {
  const sources = await readNewsSources();
  const index = sources.findIndex((s) => s.id === id);
  if (index < 0) return null;

  sources[index] = {
    ...sources[index],
    ...patch,
    id: sources[index].id,
  };
  await writeNewsSources(sources);
  return sources[index];
}

export async function listNewsItems(status?: NewsItemStatus): Promise<NewsItem[]> {
  const items = await readNewsItems();
  const filtered = status ? items.filter((i) => i.status === status) : items;
  return filtered.sort((a, b) => {
    const byDate = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (byDate !== 0) return byDate;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export async function getNewsItem(id: string): Promise<NewsItem | null> {
  const items = await readNewsItems();
  return items.find((i) => i.id === id) || null;
}

export type CreateNewsItemInput = {
  sourceId: string;
  brand: string;
  title: string;
  summary?: string;
  url: string;
  publishedAt?: string;
  imageUrl?: string | null;
  bodyHtml?: string;
  status?: NewsItemStatus;
};

export async function createNewsItem(input: CreateNewsItemInput): Promise<NewsItem> {
  const items = await readNewsItems();
  const now = new Date().toISOString();
  const url = input.url.trim();
  const normalized = normalizeNewsUrl(url);

  if (normalized) {
    const dup = items.find((i) => normalizeNewsUrl(i.url) === normalized);
    if (dup) {
      throw new Error(`News item already exists for url: ${url}`);
    }
  }

  const id = newNewsId("news");
  const brand = input.brand.trim();
  const title = input.title.trim();
  const slug = ensureUniqueSlug(buildNewsSlug(brand, title, id), items);
  const bodyHtml = input.bodyHtml?.trim() || "";

  const item: NewsItem = {
    id,
    sourceId: input.sourceId,
    brand,
    title,
    summary: (input.summary || "").trim(),
    slug,
    url,
    bodyHtml: bodyHtml || undefined,
    publishedAt: input.publishedAt || now,
    imageUrl: input.imageUrl ?? null,
    status: input.status || "draft",
    bodyFetchedAt: bodyHtml ? now : null,
    bodyError: null,
    createdAt: now,
    updatedAt: now,
  };

  items.push(item);
  await writeNewsItems(items);
  return item;
}

export async function getNewsItemBySlug(slug: string): Promise<NewsItem | null> {
  const items = await readNewsItems();
  const key = decodeURIComponent(slug).trim().toLowerCase();
  return items.find((i) => i.slug?.toLowerCase() === key) || null;
}

export async function patchNewsItem(
  id: string,
  patch: Partial<
    Pick<
      NewsItem,
      | "title"
      | "summary"
      | "url"
      | "publishedAt"
      | "imageUrl"
      | "status"
      | "brand"
      | "bodyHtml"
      | "slug"
    >
  >
): Promise<NewsItem | null> {
  const items = await readNewsItems();
  const index = items.findIndex((i) => i.id === id);
  if (index < 0) return null;

  const next = {
    ...items[index],
    ...patch,
    id: items[index].id,
    updatedAt: new Date().toISOString(),
  };
  items[index] = next;
  await writeNewsItems(items);
  return next;
}

export type IncomingNewsDraft = {
  title: string;
  url: string;
  summary?: string;
  publishedAt?: string | null;
  imageUrl?: string | null;
  guid?: string | null;
};

/** Insert drafts that are not already present (by normalized URL). */
export async function insertDraftsFromSource(
  source: NewsSource,
  drafts: IncomingNewsDraft[]
): Promise<{ added: number; skipped: number }> {
  const items = await readNewsItems();
  const existing = new Set(items.map((i) => normalizeNewsUrl(i.url)).filter(Boolean));
  let added = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  for (const draft of drafts) {
    const url = draft.url.trim();
    const key = normalizeNewsUrl(url);
    if (!key || !draft.title.trim()) {
      skipped += 1;
      continue;
    }
    if (existing.has(key)) {
      skipped += 1;
      continue;
    }

    const id = newNewsId("news");
    const title = draft.title.trim();
    const slug = ensureUniqueSlug(buildNewsSlug(source.brand, title, id), items);
    items.push({
      id,
      sourceId: source.id,
      brand: source.brand,
      title,
      summary: (draft.summary || "").trim(),
      slug,
      url,
      publishedAt: draft.publishedAt || now,
      imageUrl: draft.imageUrl ?? null,
      status: "draft",
      bodyFetchedAt: null,
      bodyError: null,
      createdAt: now,
      updatedAt: now,
    });
    existing.add(key);
    added += 1;
  }

  if (added > 0) {
    await writeNewsItems(items);
  }
  return { added, skipped };
}
