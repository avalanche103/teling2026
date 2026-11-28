/**
 * Re-apply VOLS leaf sections for Concept EXFO + KIWI (modular / spares / instruments).
 * Usage: npx --yes tsx scripts/concept-reclassify-vols.mts
 */
import {
  defaultSectionIdForExfo,
  defaultSectionIdForKiwiTitle,
  isKiwiInstrumentSpare,
  refineSectionId,
} from "../lib/concept/section-hints";
import { readConceptProducts, writeConceptProducts, readSections } from "../lib/concept/store";

const sections = readSections();
const byId = new Map(sections.map((s) => [s.id, s]));
const products = readConceptProducts();
const moves: Array<{ sku: string; vendor: string; from: string; to: string; name: string }> = [];

function applySection(
  p: (typeof products)[number],
  nextId: number,
  vendor: string,
): void {
  const next = byId.get(nextId);
  if (!next) return;
  if (p.section_id === nextId) return;
  moves.push({
    sku: p.sku,
    vendor,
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

for (const p of products) {
  const vendor = String(p.vendor || p.metadata?.brand || "").toUpperCase();
  const articul = String(p.metadata?.articul || "");
  const name = String(p.name || "");

  if (vendor === "EXFO") {
    applySection(p, defaultSectionIdForExfo(name, articul), "EXFO");
    continue;
  }

  if (vendor === "KIWI") {
    // Prefer spare detection, then refine from price-list type / title.
    if (isKiwiInstrumentSpare(articul, name)) {
      applySection(p, refineSectionId("", articul, name, null)!, "KIWI");
      continue;
    }
    const priceSection = String(p.metadata?.price_section || p.section_name || "");
    const mapped = defaultSectionIdForKiwiTitle(priceSection);
    const nextId = refineSectionId(priceSection, articul, name, mapped ?? p.section_id);
    if (nextId != null) applySection(p, nextId, "KIWI");
  }
}

writeConceptProducts(products);

const byTo = new Map<string, number>();
const byVendor = new Map<string, number>();
for (const m of moves) {
  byTo.set(m.to, (byTo.get(m.to) || 0) + 1);
  byVendor.set(m.vendor, (byVendor.get(m.vendor) || 0) + 1);
}

console.log(
  JSON.stringify(
    {
      moved: moves.length,
      byVendor: Object.fromEntries(byVendor),
      byDestination: Object.fromEntries(byTo),
      sample: moves.slice(0, 50).map((m) => ({
        sku: m.sku,
        vendor: m.vendor,
        from: m.from,
        to: m.to,
        name: m.name.slice(0, 70),
      })),
    },
    null,
    2,
  ),
);
