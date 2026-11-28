/**
 * Hide EXFO series/category landings from the live Concept catalog + cache.
 * Usage: npx --yes tsx scripts/concept-purge-exfo-series.mts
 */
import { isExcludedExfoProduct } from "../lib/concept/exfo-filters";
import {
  readExfoCatalogCache,
  writeExfoCatalogCache,
} from "../lib/concept/exfo-catalog";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const products = readConceptProducts();
const removed: Array<{ sku: string; name: string }> = [];
const next = products.filter((p) => {
  const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") return true;
  const exclude = isExcludedExfoProduct(
    p.metadata?.articul || "",
    p.name || "",
    p.metadata?.url || "",
  );
  if (!exclude) return true;
  removed.push({ sku: p.sku, name: p.name });
  return false;
});

writeConceptProducts(next);

const cache = readExfoCatalogCache();
let cacheRemoved = 0;
if (cache) {
  const before = cache.items.length;
  cache.items = cache.items.filter(
    (i) => !isExcludedExfoProduct(i.articul, i.name, i.url),
  );
  cacheRemoved = before - cache.items.length;
  writeExfoCatalogCache(cache);
}

console.log(
  JSON.stringify(
    {
      productsRemoved: removed.length,
      removed,
      cacheRemoved,
      exfoLeft: next.filter((p) => (p.vendor || "").toUpperCase() === "EXFO")
        .length,
    },
    null,
    2,
  ),
);
