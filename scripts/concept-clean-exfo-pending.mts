/**
 * Drop EXFO series/hub pages and family landings already covered by published variants.
 * Usage: npx --yes tsx scripts/concept-clean-exfo-pending.mts
 */
import {
  isExcludedExfoProduct,
  isExfoFamilyCoveredByVariants,
} from "../lib/concept/exfo-filters";
import {
  readExfoCatalogCache,
  writeExfoCatalogCache,
} from "../lib/concept/exfo-catalog";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const products = readConceptProducts();
const publishedArts = products
  .filter((p) => {
    const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
    return vendor === "EXFO" && p.metadata?.import_status !== "new";
  })
  .map((p) => p.metadata?.articul || "");

const removed: Array<{ sku: string; art: string; name: string; reason: string }> = [];
const next = products.filter((p) => {
  const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") return true;
  const art = p.metadata?.articul || "";
  const name = p.name || "";
  const url = p.metadata?.url || "";

  if (isExcludedExfoProduct(art, name, url)) {
    removed.push({ sku: p.sku, art, name, reason: "excluded-series-or-hub" });
    return false;
  }

  if (
    p.metadata?.import_status === "new" &&
    isExfoFamilyCoveredByVariants(art, publishedArts)
  ) {
    removed.push({ sku: p.sku, art, name, reason: "family-covered-by-variant" });
    return false;
  }

  // Cyrillic slug articuls that duplicate a clean model already present.
  if (p.metadata?.import_status === "new" && /[А-ЯЁа-яё]/.test(art)) {
    removed.push({ sku: p.sku, art, name, reason: "cyrillic-slug-articul" });
    return false;
  }

  return true;
});

writeConceptProducts(next);

const cache = readExfoCatalogCache();
let cacheRemoved = 0;
if (cache) {
  const before = cache.items.length;
  const pubArts = next
    .filter((p) => (p.vendor || "").toUpperCase() === "EXFO" && p.metadata?.import_status !== "new")
    .map((p) => p.metadata?.articul || "");
  cache.items = cache.items.filter((i) => {
    if (isExcludedExfoProduct(i.articul, i.name, i.url)) return false;
    if (isExfoFamilyCoveredByVariants(i.articul, pubArts)) return false;
    if (/[А-ЯЁа-яё]/.test(i.articul)) return false;
    return true;
  });
  cacheRemoved = before - cache.items.length;
  writeExfoCatalogCache(cache);
}

const pendingLeft = next.filter(
  (p) =>
    (p.vendor || "").toUpperCase() === "EXFO" &&
    p.metadata?.import_status === "new",
).length;

console.log(
  JSON.stringify(
    {
      productsRemoved: removed.length,
      byReason: removed.reduce<Record<string, number>>((acc, r) => {
        acc[r.reason] = (acc[r.reason] || 0) + 1;
        return acc;
      }, {}),
      sample: removed.slice(0, 40),
      cacheRemoved,
      pendingExfoLeft: pendingLeft,
    },
    null,
    2,
  ),
);
