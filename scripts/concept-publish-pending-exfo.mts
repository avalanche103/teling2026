/**
 * Publish all pending Concept EXFO products into defaultSectionIdForExfo leaves.
 * Usage: npx --yes tsx scripts/concept-publish-pending-exfo.mts
 */
import { publishConceptProducts, listPendingConceptProducts } from "../lib/concept/pending";
import { defaultSectionIdForExfo } from "../lib/concept/section-hints";
import { readSections } from "../lib/concept/store";

const sections = new Map(readSections().map((s) => [s.id, s.name]));
const pending = listPendingConceptProducts().filter(
  (p) => String(p.vendor || "").toUpperCase() === "EXFO",
);

const bySection = new Map<number, number[]>();
const plan: Array<{ id: number; art: string; sectionId: number; section: string }> = [];

for (const p of pending) {
  const sectionId = defaultSectionIdForExfo(p.name, p.articul);
  const list = bySection.get(sectionId) || [];
  list.push(p.id);
  bySection.set(sectionId, list);
  plan.push({
    id: p.id,
    art: p.articul,
    sectionId,
    section: sections.get(sectionId) || String(sectionId),
  });
}

let published = 0;
const missing: number[] = [];
for (const [sectionId, ids] of bySection) {
  const result = publishConceptProducts({ ids, sectionId });
  published += result.published;
  missing.push(...result.missingIds);
}

const left = listPendingConceptProducts().filter(
  (p) => String(p.vendor || "").toUpperCase() === "EXFO",
).length;

const byDest: Record<string, number> = {};
for (const row of plan) {
  byDest[row.section] = (byDest[row.section] || 0) + 1;
}

console.log(
  JSON.stringify(
    {
      planned: plan.length,
      published,
      missing,
      pendingExfoLeft: left,
      byDestination: byDest,
      sample: plan.slice(0, 30),
    },
    null,
    2,
  ),
);
