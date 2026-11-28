/**
 * Seed filterable chars + selected_filters for «Измерительное оборудование для СКС» leaves.
 * Usage: npx --yes tsx scripts/concept-seed-sks-filters.mts
 */
import type { ProductCharGroup, ProductRaw } from "../lib/types";
import { readConceptProducts, writeConceptProducts, readSections, writeSections } from "../lib/concept/store";

const SKS_PARENT_ID = 682;

/** sectionId → selected_filters keys (brand/price + char:…). */
const SECTION_FILTERS: Record<number, string[]> = {
  // Кабельные тестеры СКС — mostly SSD, enable useful existing facets.
  683: [
    "brand",
    "price",
    "char:Тип товара",
    "char:Типы тестируемого кабеля",
    "char:Дисплей",
    "char:Интерфейсные разъемы",
  ],
  // E1
  675: ["brand", "price", "char:Комплектация"],
  // ADSL
  676: ["brand", "price", "char:Вид", "char:Стандарт"],
  // Gigabit Ethernet
  677: ["brand", "price", "char:Комплектация"],
  // 10G Ethernet
  678: ["brand", "price", "char:Комплектация"],
  // RF / АФУ
  680: ["brand", "price", "char:Вид оборудования", "char:Диапазон частот"],
};

function upsertChar(
  chars: ProductCharGroup[] | undefined,
  name: string,
  value: string,
): ProductCharGroup[] {
  const groups = Array.isArray(chars) ? [...chars] : [];
  let group = groups.find((g) => g.name?.trim() === "Характеристики");
  if (!group) {
    group = { name: "Характеристики", items: [] };
    groups.unshift(group);
  }
  const items = [...(group.items || [])];
  const idx = items.findIndex((it) => it.name?.trim() === name);
  if (idx >= 0) items[idx] = { ...items[idx], value };
  else items.push({ name, value });
  group.items = items;
  return groups.map((g) => (g.name?.trim() === "Характеристики" ? group! : g));
}

function kitLabel(name: string, art: string): string | null {
  const blob = `${name} ${art}`;
  const m = blob.match(/\bKIT\s*([12])\b/i) || blob.match(/\bKIT\s*([12])\b/i);
  if (m) return `KIT ${m[1]}`;
  if (/\bKit\b/i.test(blob) && !/\bKIT\s*[12]\b/i.test(blob)) return "Kit";
  return null;
}

function adslStandard(name: string, art: string): string | null {
  const blob = `${name} ${art}`.toUpperCase();
  if (/VDSL|2115/.test(blob)) return "ADSL/VDSL";
  if (/ANNEX\s*B|2110B/.test(blob)) return "ADSL Annex B";
  if (/ANNEX\s*A|2110A/.test(blob)) return "ADSL Annex A";
  return null;
}

function adslKind(name: string, art: string): string {
  const blob = `${name} ${art}`.toLowerCase();
  if (/зарядн|прикуривател|аксессуар|кабель|адаптер/.test(blob)) return "Аксессуар";
  if (/тестер|анализатор/.test(blob)) return "Тестер";
  return "Прочее";
}

function rfKind(name: string, art: string): string {
  const blob = `${name} ${art}`.toLowerCase();
  if (/спектр|9200/.test(blob)) return "Анализатор спектра";
  if (/афу|антенн|фидер|9100/.test(blob)) return "Анализатор АФУ";
  return "Прочее";
}

function rfFrequency(name: string, art: string): string | null {
  const blob = `${name} ${art}`;
  const range =
    blob.match(/(\d+\s*[кkмm]?Гц\s*[-–—]\s*\d+\s*[кkмm]?Гц)/i) ||
    blob.match(/(\d+\s*[кkмmHzГц]+\s*[-–—]\s*\d+\s*[кkмmHzГц]+)/i);
  if (range?.[1]) return range[1].replace(/\s+/g, "").replace(/–|—/g, "-");
  if (/9200/i.test(blob)) return "9кГц-6ГГц";
  if (/9100A/i.test(blob)) return "1МГц-4ГГц";
  if (/9100B/i.test(blob)) return "1МГц-4ГГц";
  if (/9100(?![AB])/i.test(blob)) return "1МГц-4ГГц";
  return null;
}

const products = readConceptProducts();
const updatedBySection = new Map<number, number>();

for (const p of products as ProductRaw[]) {
  if (!(p.section_id in SECTION_FILTERS) || p.section_id === 683) continue;
  // 683 is SSD-heavy; Concept products there are rare — skip seeding unless Concept KIWI later.
  const art = String(p.metadata?.articul || "");
  const name = String(p.name || "");
  let chars = p.metadata?.chars;
  let touched = false;

  if (p.section_id === 675) {
    const kit = kitLabel(name, art) || "Kit";
    chars = upsertChar(chars, "Комплектация", kit);
    touched = true;
  } else if (p.section_id === 676) {
    chars = upsertChar(chars, "Вид", adslKind(name, art));
    const std = adslStandard(name, art);
    if (std) chars = upsertChar(chars, "Стандарт", std);
    touched = true;
  } else if (p.section_id === 677 || p.section_id === 678) {
    const kit = kitLabel(name, art);
    if (kit) {
      chars = upsertChar(chars, "Комплектация", kit);
      touched = true;
    }
  } else if (p.section_id === 680) {
    chars = upsertChar(chars, "Вид оборудования", rfKind(name, art));
    const freq = rfFrequency(name, art);
    if (freq) chars = upsertChar(chars, "Диапазон частот", freq);
    touched = true;
  }

  if (touched) {
    p.metadata = { ...p.metadata, chars };
    updatedBySection.set(p.section_id, (updatedBySection.get(p.section_id) || 0) + 1);
  }
}

writeConceptProducts(products);

const sections = readSections();
const filterUpdates: Record<number, string[]> = {};
for (const s of sections) {
  if (s.parent !== SKS_PARENT_ID && s.id !== SKS_PARENT_ID) continue;
  const filters = SECTION_FILTERS[s.id];
  if (!filters) {
    // Parent hub: brand + price only.
    if (s.id === SKS_PARENT_ID) {
      s.metadata = { ...s.metadata, selected_filters: ["brand", "price"] };
      filterUpdates[s.id] = ["brand", "price"];
    }
    continue;
  }
  s.metadata = { ...s.metadata, selected_filters: filters };
  filterUpdates[s.id] = filters;
}
writeSections(sections);

console.log(
  JSON.stringify(
    {
      productsUpdated: Object.fromEntries(updatedBySection),
      filterUpdates,
    },
    null,
    2,
  ),
);
