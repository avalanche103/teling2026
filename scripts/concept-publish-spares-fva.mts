/**
 * Publish EXFO instrument spares (685) + standalone FVA attenuators (494).
 * Usage: npx --yes tsx scripts/concept-publish-spares-fva.mts
 */
import { improveExfoDisplayName } from "../lib/concept/exfo-content";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const SERIES_JUNK = /лабораторное оборудование|серия maxtester/i;
const products = readConceptProducts();
const fvaSkus = ["920000-00263", "920000-00264", "920000-00148"] as const;
const keepFvaSku = "920000-00263";

let published = 0;
let renamed = 0;
let hiddenDup = 0;
let keptJunkHidden = 0;

for (const p of products) {
  const vendor = String(p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") continue;

  const art = String(p.metadata?.articul || "");
  const name = String(p.name || "");

  if (SERIES_JUNK.test(name)) {
    p.visible = false;
    keptJunkHidden += 1;
    continue;
  }

  if (p.section_id === 685) {
    const meta = { ...(p.metadata || {}) } as Record<string, unknown>;
    delete meta.import_status;
    delete meta.absent_from_price;
    p.metadata = meta as typeof p.metadata;
    p.visible = true;
    published += 1;
    const improved = improveExfoDisplayName(name, art, p.section_name);
    if (improved && improved !== name) {
      p.name = improved;
      renamed += 1;
    }
    continue;
  }

  if (p.section_id === 494 && /fva|аттеню/i.test(`${name} ${art}`)) {
    if (p.sku === keepFvaSku) {
      const meta = { ...(p.metadata || {}) } as Record<string, unknown>;
      delete meta.import_status;
      delete meta.absent_from_price;
      p.metadata = meta as typeof p.metadata;
      p.visible = true;
      const improved = improveExfoDisplayName(name, art, p.section_name);
      if (improved) p.name = improved;
      published += 1;
    } else if ((fvaSkus as readonly string[]).includes(p.sku)) {
      p.visible = false;
      hiddenDup += 1;
    }
  }
}

writeConceptProducts(products);
console.log(
  JSON.stringify({ published, renamed, hiddenDup, keptJunkHidden, keepFvaSku }, null, 2),
);
