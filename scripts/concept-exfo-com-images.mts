/**
 * Replace EXFO logo/placeholder photos with packshots from www.exfo.com.
 * Usage: npx --yes tsx scripts/concept-exfo-com-images.mts [limit] [sku]
 */
import {
  enrichFromExfoCom,
  ensureExfoComUrlIndex,
  productNeedsExfoComPhotos,
} from "../lib/concept/exfo-com-images";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const limit = Number(process.argv[2] || 80);
const onlySku = process.argv[3] || "";
const force = process.argv.includes("--force");

const urls = await ensureExfoComUrlIndex(false);
const products = readConceptProducts();
const targets = [];

for (const p of products) {
  const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") continue;
  if (onlySku && p.sku !== onlySku) continue;
  if (force || (await productNeedsExfoComPhotos(p.sku, p.metadata?.pictures))) {
    targets.push(p);
  }
}

console.log(`candidates ${targets.length}, processing up to ${limit}`);

let ok = 0;
let failed = 0;
const errors: Array<{ sku: string; error: string }> = [];

for (const p of targets.slice(0, limit)) {
  const result = await enrichFromExfoCom({
    sku: p.sku,
    articul: p.metadata?.articul || "",
    name: p.name || "",
    urls,
    preferredPageUrl: p.metadata?.exfo_en_url || p.metadata?.url,
  });
  if (result.ok) {
    p.metadata.pictures = result.pictures;
    if (result.pageUrl) {
      p.metadata.exfo_en_url = result.pageUrl;
    }
    ok += 1;
    console.log("OK", p.sku, p.metadata?.articul, result.pictures.length, result.pageUrl);
  } else {
    failed += 1;
    errors.push({ sku: p.sku, error: result.error || "failed" });
    console.log("FAIL", p.sku, p.metadata?.articul, result.error, result.pageUrl || "");
  }
  if ((ok + failed) % 10 === 0) writeConceptProducts(products);
  await new Promise((r) => setTimeout(r, 200));
}

writeConceptProducts(products);
console.log(JSON.stringify({ ok, failed, errors: errors.slice(0, 30) }, null, 2));
