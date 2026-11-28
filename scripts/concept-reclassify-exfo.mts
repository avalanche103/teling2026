/**
 * Re-apply defaultSectionIdForExfo to all Concept EXFO products.
 * Prefer scripts/concept-reclassify-vols.mts (EXFO + KIWI modular/spares).
 * Usage: npx --yes tsx scripts/concept-reclassify-exfo.mts
 */
import { defaultSectionIdForExfo } from "../lib/concept/section-hints";
import { readConceptProducts, writeConceptProducts, readSections } from "../lib/concept/store";

const sections = readSections();
const byId = new Map(sections.map((s) => [s.id, s]));
const products = readConceptProducts();
const moves: Array<{ sku: string; from: string; to: string; name: string }> = [];

for (const p of products) {
  const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") continue;
  const nextId = defaultSectionIdForExfo(p.name || "", p.metadata?.articul || "");
  const next = byId.get(nextId);
  if (!next) continue;
  if (p.section_id === nextId) continue;
  moves.push({
    sku: p.sku,
    from: `${p.section_id}:${p.section_name}`,
    to: `${next.id}:${next.name}`,
    name: p.name,
  });
  p.section_id = next.id;
  p.section_name = next.name;
  p.metadata = {
    ...p.metadata,
    type: next.name,
    sections: [next.id],
  };
}

writeConceptProducts(products);

const byTo = new Map<string, number>();
for (const m of moves) byTo.set(m.to, (byTo.get(m.to) || 0) + 1);

console.log(
  JSON.stringify(
    {
      moved: moves.length,
      byDestination: Object.fromEntries(byTo),
      sample: moves.slice(0, 40).map((m) => ({
        sku: m.sku,
        from: m.from,
        to: m.to,
        name: m.name.slice(0, 70),
      })),
    },
    null,
    2,
  ),
);
