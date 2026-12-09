/**
 * Re-apply cleanArticleBody to stored news bodies (datelines, boilerplate, etc.).
 * Usage: npx --yes tsx scripts/news-reclean-bodies.mts
 */
import { cleanArticleBody } from "../lib/news/clean-body";
import { htmlToPlainSummary } from "../lib/news/sanitize";
import { readNewsItems, writeNewsItems } from "../lib/news/store";

async function main() {
  const items = await readNewsItems();
  let changed = 0;
  const now = new Date().toISOString();

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item.bodyHtml?.trim()) continue;

    const cleaned = cleanArticleBody(item.bodyHtml, { heroUrl: item.imageUrl });
    const summary = htmlToPlainSummary(cleaned, 400);
    if (cleaned === item.bodyHtml && summary === (item.summary || "")) continue;

    items[i] = {
      ...item,
      bodyHtml: cleaned,
      summary,
      updatedAt: now,
    };
    changed += 1;
  }

  if (changed > 0) {
    await writeNewsItems(items);
  }

  console.log(JSON.stringify({ total: items.length, changed }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
