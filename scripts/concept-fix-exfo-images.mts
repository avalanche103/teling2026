/**
 * Clear bad EXFO remote/placeholder photos and re-enrich from product pages.
 * Usage: npx --yes tsx scripts/concept-fix-exfo-images.mts [limit]
 */
import { enrichConceptProducts } from "../lib/concept/enrich";
import { readConceptProducts } from "../lib/concept/store";

const limit = Number(process.argv[2] || 200);

const exfoIds = readConceptProducts()
  .filter((p) => {
    const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
    return vendor.includes("EXFO") || /\bEXFO\b/i.test(p.name || "");
  })
  .map((p) => p.id);

console.log(`EXFO products: ${exfoIds.length}, enriching up to ${limit}…`);

const result = await enrichConceptProducts({
  onlyMissing: true,
  limit,
  productIds: exfoIds,
  delayMs: 250,
  sanitizeFirst: true,
});

console.log(JSON.stringify(result, null, 2));
