import { readFileSync } from "fs";
import path from "path";

function load(p: string) {
  try {
    const t = readFileSync(p, "utf8").trim();
    if (!t || t.startsWith("version https")) return [] as any[];
    return JSON.parse(t) as any[];
  } catch {
    return [];
  }
}

const sections = new Set([512, 513, 514, 515]);
const files = [
  "data/products.json",
  "data/products.microinform.json",
  "data/products.concept.json",
  "data/products.lan-union.json",
];

const rows: any[] = [];
for (const f of files) {
  for (const p of load(path.join(process.cwd(), f))) {
    if (!sections.has(p.section_id)) continue;
    rows.push({
      file: f,
      id: p.id,
      sku: p.sku,
      vendor: p.vendor || "",
      brand: p.metadata?.brand || "",
      supplier: p.supplier || (f.includes("lan-union") ? "lan-union" : f.includes("microinform") ? "microinform" : f.includes("concept") ? "concept" : "ssd"),
      visible: p.visible !== false,
      section: p.section_id,
    });
  }
}

const byBrand: Record<string, number> = {};
const bySupplier: Record<string, { v: number; h: number }> = {};
for (const r of rows) {
  const b = (r.brand || r.vendor || "?").trim() || "?";
  byBrand[b] = (byBrand[b] || 0) + 1;
  const k = r.supplier;
  bySupplier[k] ||= { v: 0, h: 0 };
  if (r.visible) bySupplier[k].v += 1;
  else bySupplier[k].h += 1;
}

console.log(JSON.stringify({ total: rows.length, byBrand, bySupplier }, null, 2));
console.log(
  "non-allowed visible",
  rows.filter(
    (r) =>
      r.visible &&
      !/lan\s*union|teling/i.test(`${r.brand} ${r.vendor}`) &&
      r.supplier !== "lan-union",
  ).length,
);
