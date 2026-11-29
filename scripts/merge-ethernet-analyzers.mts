/**
 * Merge Gigabit (677) + 10G (678) Ethernet analyzers into one section 677
 * «Анализаторы Ethernet-сетей».
 * Usage: npx --yes tsx scripts/merge-ethernet-analyzers.mts
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const NEW_NAME = "Анализаторы Ethernet-сетей";
const NEW_SLUG = "analizatory_ethernet_setey";
const KEEP_ID = 677;
const DROP_ID = 678;

const root = process.cwd();
const sectionsPath = path.join(root, "data", "sections.json");
const productsPath = path.join(root, "data", "products.concept.json");

type Section = {
  id: number;
  name: string;
  external_id: string;
  metadata: Record<string, unknown> & { name?: string; code?: string };
};

type Product = {
  sku: string;
  section_id: number;
  section_name: string;
  metadata?: Record<string, unknown> & { articul?: string; type?: string; sections?: number[] };
};

const sections = JSON.parse(readFileSync(sectionsPath, "utf8")) as Section[];
const keep = sections.find((s) => s.id === KEEP_ID);
if (!keep) throw new Error("section 677 not found");

keep.name = NEW_NAME;
keep.external_id = NEW_SLUG;
keep.metadata = {
  ...keep.metadata,
  name: NEW_NAME,
  code: NEW_SLUG,
};

const nextSections = sections.filter((s) => s.id !== DROP_ID);
writeFileSync(sectionsPath, `${JSON.stringify(nextSections, null, 2)}\n`, "utf8");

const products = JSON.parse(readFileSync(productsPath, "utf8")) as Product[];
let moved = 0;
for (const p of products) {
  if (p.section_id !== DROP_ID && p.section_id !== KEEP_ID) continue;
  if (p.section_id === DROP_ID) moved += 1;
  p.section_id = KEEP_ID;
  p.section_name = NEW_NAME;
  p.metadata = {
    ...p.metadata,
    type: NEW_NAME,
    sections: [KEEP_ID],
  };
}
writeFileSync(productsPath, `${JSON.stringify(products, null, 2)}\n`, "utf8");

const inKeep = products.filter((p) => p.section_id === KEEP_ID);
const leftover = products.filter((p) => p.section_id === DROP_ID);

console.log(
  JSON.stringify(
    {
      moved,
      in677: inKeep.length,
      leftover678: leftover.length,
      section: { id: KEEP_ID, name: keep.name, slug: keep.external_id },
      skus: inKeep.map((p) => `${p.sku} ${p.metadata?.articul || ""}`),
    },
    null,
    2,
  ),
);
