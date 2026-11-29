/**
 * Move SSD weld-family spares (electrodes / batteries / power cords) from
 * «Сварочные аппараты» (487) into «Запасные части приборов» (685).
 * Usage: npx --yes tsx scripts/ssd-reclassify-weld-spares.mts
 */
import fs from "node:fs";
import path from "node:path";
import { isWeldFamilySpare, INSTRUMENT_SPARES_SECTION_ID } from "../lib/concept/section-hints";

const PRODUCTS_PATH = path.join(process.cwd(), "data", "products.json");
const SECTIONS_PATH = path.join(process.cwd(), "data", "sections.json");
const WELDERS_SECTION_ID = 487;

type Product = {
  sku?: string;
  name?: string;
  original_name?: string;
  section_id?: number;
  section_name?: string;
  metadata?: { articul?: string; type?: string; sections?: number[]; [k: string]: unknown };
  [k: string]: unknown;
};

type Section = { id: number; name: string };

const sections = JSON.parse(fs.readFileSync(SECTIONS_PATH, "utf8")) as Section[];
const sparesSection = sections.find((s) => s.id === INSTRUMENT_SPARES_SECTION_ID);
if (!sparesSection) {
  throw new Error(`Section ${INSTRUMENT_SPARES_SECTION_ID} not found`);
}

const products = JSON.parse(fs.readFileSync(PRODUCTS_PATH, "utf8")) as Product[];
const moves: Array<{ sku: string; from: string; name: string }> = [];

for (const p of products) {
  if (Number(p.section_id) !== WELDERS_SECTION_ID) continue;
  const name = String(p.name || p.original_name || "");
  const articul = String(p.metadata?.articul || p.sku || "");
  if (!isWeldFamilySpare(articul, name)) continue;

  moves.push({
    sku: String(p.sku || ""),
    from: `${p.section_id}:${p.section_name}`,
    name,
  });
  p.section_id = sparesSection.id;
  p.section_name = sparesSection.name;
  p.metadata = {
    ...p.metadata,
    type: sparesSection.name,
    sections: [sparesSection.id],
  };
}

fs.writeFileSync(PRODUCTS_PATH, `${JSON.stringify(products, null, 2)}\n`, "utf8");

console.log(
  JSON.stringify(
    {
      moved: moves.length,
      to: `${sparesSection.id}:${sparesSection.name}`,
      items: moves.map((m) => ({ sku: m.sku, name: m.name.slice(0, 80) })),
    },
    null,
    2,
  ),
);
