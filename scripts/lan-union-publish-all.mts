import { enrichLanUnionProducts, readUrlMap } from "../lib/lan-union/enrich";
import {
  listPendingLanUnionProducts,
  publishLanUnionProducts,
} from "../lib/lan-union/pending";
import { readLanUnionProducts } from "../lib/lan-union/store";
import { invalidateProductCaches, invalidateSectionCaches } from "../lib/data";

async function main() {
  const products = readLanUnionProducts();
  const pendingBefore = listPendingLanUnionProducts();
  console.log("catalog", products.length, "pending", pendingBefore.length);
  console.log("url-map size", Object.keys(readUrlMap()).length);

  const needEnrich = products.filter((p) => {
    if (p.metadata?.absent_from_price) return false;
    const hasDesc = Boolean(p.metadata?.description?.trim());
    const hasPics = (p.metadata?.pictures?.length || 0) > 0;
    return !hasDesc || !hasPics;
  });
  console.log("need enrich", needEnrich.length);

  const batchSize = 40;
  let totalSucceeded = 0;
  let totalFailed = 0;
  let totalSkipped = 0;
  let totalImages = 0;
  const noUrl: string[] = [];

  for (let i = 0; i < needEnrich.length; i += batchSize) {
    const batch = needEnrich.slice(i, i + batchSize);
    const ids = batch.map((p) => p.id);
    const result = await enrichLanUnionProducts({
      onlyMissing: true,
      limit: ids.length,
      productIds: ids,
      rebuildUrlMap: false,
    });
    console.log(`enrich ${i + 1}-${i + batch.length}/${needEnrich.length}`, {
      succeeded: result.succeeded,
      failed: result.failed,
      skipped: result.skipped,
      images: result.imagesDownloaded,
      errors: result.errors.slice(0, 3),
    });
    totalSucceeded += result.succeeded;
    totalFailed += result.failed;
    totalSkipped += result.skipped;
    totalImages += result.imagesDownloaded;
    for (const err of result.errors) {
      const m = err.match(/^([^:]+): нет URL/);
      if (m) noUrl.push(m[1]);
    }
  }

  console.log("enrich totals", {
    totalSucceeded,
    totalFailed,
    totalSkipped,
    totalImages,
    noUrl: [...new Set(noUrl)].slice(0, 30),
    noUrlCount: new Set(noUrl).size,
  });

  const pending = listPendingLanUnionProducts();
  console.log("publishing all pending", pending.length);
  // Publish in chunks to keep memory/logs sane
  let published = 0;
  for (let i = 0; i < pending.length; i += 100) {
    const ids = pending.slice(i, i + 100).map((p) => p.id);
    const pub = publishLanUnionProducts({ ids });
    published += pub.published;
    console.log(`publish chunk ${i + 1}-${i + ids.length}: +${pub.published}`);
  }

  invalidateProductCaches();
  invalidateSectionCaches();

  const after = readLanUnionProducts();
  const visible = after.filter((p) => p.visible !== false).length;
  const withDesc = after.filter((p) => (p.metadata?.description || "").trim()).length;
  const withPics = after.filter((p) => (p.metadata?.pictures?.length || 0) > 0).length;
  console.log("done", {
    total: after.length,
    visible,
    stillPending: listPendingLanUnionProducts().length,
    withDesc,
    withPics,
    published,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
