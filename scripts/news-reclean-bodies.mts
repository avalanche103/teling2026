/**
 * Re-sanitize + clean stored news bodies, attach relatedSkus, rewrite product links,
 * and hide Moxa items.
 *
 * Usage: npx --yes tsx scripts/news-reclean-bodies.mts
 */
import { cleanArticleBody, unwrapPartnerChrome } from "../lib/news/clean-body";
import {
  resolveNewsRelatedSkus,
  rewriteBodyLinksToCatalog,
} from "../lib/news/related-products";
import { htmlToPlainSummary, sanitizeArticleHtml } from "../lib/news/sanitize";
import { readNewsItems, writeNewsItems } from "../lib/news/store";

function isMoxaItem(item: { sourceId?: string; brand?: string }): boolean {
  const sourceId = (item.sourceId || "").toLowerCase();
  if (sourceId.startsWith("moxa")) return true;
  return /^moxa$/i.test((item.brand || "").trim());
}

async function main() {
  const items = await readNewsItems();
  let cleaned = 0;
  let relatedUpdated = 0;
  let moxaHidden = 0;
  const now = new Date().toISOString();

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    let next = { ...item };
    let touched = false;

    if (isMoxaItem(item) && item.status !== "hidden") {
      next = { ...next, status: "hidden", updatedAt: now };
      moxaHidden += 1;
      touched = true;
    }

    if (item.bodyHtml?.trim()) {
      const pageUrl = item.url || "https://teling.by/";
      // Partner widgets need class hooks first, then attr strip, then semantic clean.
      let bodyHtml = unwrapPartnerChrome(item.bodyHtml);
      bodyHtml = sanitizeArticleHtml(bodyHtml, pageUrl);
      bodyHtml = cleanArticleBody(bodyHtml, {
        heroUrl: item.imageUrl,
        title: item.title,
      });
      const relatedSkus = resolveNewsRelatedSkus({
        title: item.title,
        summary: item.summary,
        bodyHtml,
        brand: item.brand,
      });
      bodyHtml = rewriteBodyLinksToCatalog(bodyHtml, relatedSkus);
      const summary = htmlToPlainSummary(bodyHtml, 400);

      const sameBody = bodyHtml === (item.bodyHtml || "");
      const sameSummary = summary === (item.summary || "");
      const sameSkus =
        JSON.stringify(relatedSkus) === JSON.stringify(item.relatedSkus || []);

      if (!sameBody || !sameSummary || !sameSkus) {
        next = {
          ...next,
          bodyHtml,
          summary,
          relatedSkus,
          updatedAt: now,
        };
        cleaned += 1;
        if (!sameSkus) relatedUpdated += 1;
        touched = true;
      }
    }

    if (touched) items[i] = next;
  }

  await writeNewsItems(items);

  console.log(
    JSON.stringify(
      {
        total: items.length,
        cleaned,
        relatedUpdated,
        moxaHidden,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
