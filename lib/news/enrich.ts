import { cleanArticleBody } from "./clean-body";
import { fetchArticle } from "./fetch-article";
import {
  resolveNewsRelatedSkus,
  rewriteBodyLinksToCatalog,
} from "./related-products";
import { htmlToPlainSummary } from "./sanitize";
import { readNewsItems, writeNewsItems } from "./store";

function isWeakHeroUrl(url: string | null | undefined): boolean {
  if (!url?.trim()) return true;
  return /logo|icon|sprite|favicon|subscription|placeholder|1x1/i.test(url);
}

function pickBestImage(
  fromArticle: string | null | undefined,
  fromList: string | null | undefined
): string | null {
  if (fromArticle && !isWeakHeroUrl(fromArticle)) return fromArticle;
  if (fromList && !isWeakHeroUrl(fromList)) return fromList;
  return fromArticle?.trim() || fromList?.trim() || null;
}

export type EnrichBodiesResult = {
  attempted: number;
  filled: number;
  failed: number;
  errors: { id: string; error: string }[];
};

/** Fetch full article HTML for items missing bodyHtml (capped per run). */
export async function enrichNewsBodies(options?: {
  limit?: number;
  onlyIds?: string[];
  /** Re-fetch even when bodyHtml already exists. */
  force?: boolean;
  /** Optional URL substring filter, e.g. "dlink.ru". */
  urlIncludes?: string;
}): Promise<EnrichBodiesResult> {
  const limit = options?.limit ?? 40;
  const items = await readNewsItems();
  const allow = options?.onlyIds ? new Set(options.onlyIds) : null;
  const urlNeedle = options?.urlIncludes?.toLowerCase();

  const targets = items.filter((item) => {
    if (allow && !allow.has(item.id)) return false;
    if (!item.url?.trim()) return false;
    if (urlNeedle && !item.url.toLowerCase().includes(urlNeedle)) return false;
    if (options?.force) return true;
    const hasBody = Boolean(item.bodyHtml && item.bodyHtml.replace(/<[^>]+>/g, "").trim().length >= 80);
    return !hasBody;
  });

  const batch = targets.slice(0, limit);
  let filled = 0;
  let failed = 0;
  const errors: { id: string; error: string }[] = [];
  const now = new Date().toISOString();

  for (const item of batch) {
    const index = items.findIndex((i) => i.id === item.id);
    if (index < 0) continue;
    try {
      const article = await fetchArticle(item.url);
      // Re-clean with feed title so Kiwitech lead continuations get the headline.
      let bodyHtml = cleanArticleBody(article.bodyHtml, {
        heroUrl: pickBestImage(article.imageUrl, items[index].imageUrl),
        title: items[index].title,
      });
      const draft = {
        ...items[index],
        bodyHtml,
        summary: htmlToPlainSummary(bodyHtml, 400),
        imageUrl: pickBestImage(article.imageUrl, items[index].imageUrl),
        brand: items[index].brand,
        title: items[index].title,
      };
      const relatedSkus = resolveNewsRelatedSkus(draft);
      bodyHtml = rewriteBodyLinksToCatalog(bodyHtml, relatedSkus);
      items[index] = {
        ...items[index],
        bodyHtml,
        summary: htmlToPlainSummary(bodyHtml, 400),
        imageUrl: pickBestImage(article.imageUrl, items[index].imageUrl),
        relatedSkus,
        bodyFetchedAt: now,
        bodyError: null,
        updatedAt: now,
      };
      filled += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      items[index] = {
        ...items[index],
        bodyFetchedAt: now,
        bodyError: message.slice(0, 400),
        updatedAt: now,
      };
      failed += 1;
      errors.push({ id: item.id, error: message.slice(0, 200) });
    }
  }

  if (batch.length > 0) {
    await writeNewsItems(items);
  }

  return {
    attempted: batch.length,
    filled,
    failed,
    errors,
  };
}
