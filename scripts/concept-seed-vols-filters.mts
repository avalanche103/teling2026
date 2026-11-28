/**
 * Seed filterable chars for Модульные решения / Запасные части + section selected_filters.
 * Usage: npx --yes tsx scripts/concept-seed-vols-filters.mts
 */
import type { ProductCharGroup, ProductRaw } from "../lib/types";
import { readConceptProducts, writeConceptProducts, readSections, writeSections } from "../lib/concept/store";

const MODULAR_ID = 684;
const SPARES_ID = 685;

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

function modularKind(name: string, art: string): string {
  const blob = `${name} ${art}`.toLowerCase();
  if (/платформ|\bftb-1v2|\bftb-[245]\b|\bftb-500|\bltb-|\bosics|\bctp10/.test(blob)) {
    return "Платформа";
  }
  // Avoid matching «определитель» (contains «делитель» as a substring).
  if (
    /переключател|(?:^|[^а-яёa-z0-9])делитель(?:[^а-яёa-z0-9]|$)|\bftbx-91|\bftbx-96/.test(
      blob,
    )
  ) {
    return "Оптический коммутатор";
  }
  if (/измерител.*мощн|power.?meter|\bftbx-1750/.test(blob)) {
    return "Модуль измерителя мощности";
  }
  if (/источник|\bftbx-2150/.test(blob) && !/видимого|vfl/.test(blob)) {
    return "Модуль источника излучения";
  }
  if (/спектр|дисперс|osa|\bftbx-5\d{3}|\bftb-5\d{3}/.test(blob)) {
    return "Модуль анализатора";
  }
  if (/транспорт|power blazer|\bftbx-8\d{3}/.test(blob)) {
    return "Модуль анализатора транспорта";
  }
  if (/рефлект|otdr|\bftbx-7|\bftb-7/.test(blob) || /модул/.test(blob)) {
    return "Модуль OTDR";
  }
  return "Прочее";
}

function fiberType(name: string, art: string): string | null {
  const blob = `${name} ${art}`.toLowerCase();
  if (/quad|sm.?\/.?mm|mm.?\/.?sm|одномодов.*многомодов|многомодов.*одномодов/.test(blob)) {
    return "SM и MM";
  }
  if (/\bmm\b|многомод|850\s*\/\s*1300/.test(blob) && !/\bsm\b|одномод|1310/.test(blob)) {
    return "MM";
  }
  if (/\bsm\b|одномод|1310|1550|1625|1490/.test(blob)) return "SM";
  return null;
}

function spareKind(name: string, art: string): string {
  const blob = `${name} ${art}`.toLowerCase();
  if (/батаре|аккумулятор|-btr|gp-\d{3,5}/.test(blob) && !/сумк|bag/.test(blob)) {
    return "Батарея";
  }
  if (/сумк|чехол|-bag|_bag|gp-10-/.test(blob)) return "Сумка";
  if (/адаптер|разъем|разъём|\beui-|\bfoa|\bfoas/.test(blob)) return "Адаптер";
  return "Прочее";
}

function connectorType(name: string, art: string): string | null {
  const a = String(art || "").toUpperCase();
  const blob = `${name} ${art}`.toUpperCase();
  // Prefer articul suffix over sometimes-wrong name text (e.g. 435X-ST titled «… SC»).
  if (/-(FC|SC|LC|ST)\b/.test(a)) return a.match(/-(FC|SC|LC|ST)\b/)![1];
  if (/FOA-22|EUI-89|\bFC\b/.test(blob)) return "FC";
  if (/FOA-32|EUI-91|FOAS-22|\bSC\b/.test(blob)) return "SC";
  if (/FOA-54|EUI-95|U25|1[,.]25|\bLC\b/.test(blob)) return "LC";
  if (/EUI-98|\bST\b/.test(blob)) return "ST";
  if (/FOA-96/.test(blob)) return "Universal";
  return null;
}

const products = readConceptProducts();
let modularUpdated = 0;
let sparesUpdated = 0;
const modularKinds = new Map<string, number>();
const spareKinds = new Map<string, number>();

for (const p of products as ProductRaw[]) {
  if (p.section_id === MODULAR_ID) {
    const art = String(p.metadata?.articul || "");
    const name = String(p.name || "");
    const kind = modularKind(name, art);
    modularKinds.set(kind, (modularKinds.get(kind) || 0) + 1);
    let chars = upsertChar(p.metadata?.chars, "Вид оборудования", kind);
    const fiber = fiberType(name, art);
    if (fiber) chars = upsertChar(chars, "Тип волокна", fiber);
    p.metadata = { ...p.metadata, chars };
    modularUpdated += 1;
    continue;
  }

  if (p.section_id === SPARES_ID) {
    const art = String(p.metadata?.articul || "");
    const name = String(p.name || "");
    const kind = spareKind(name, art);
    spareKinds.set(kind, (spareKinds.get(kind) || 0) + 1);
    let chars = upsertChar(p.metadata?.chars, "Вид", kind);
    if (kind === "Адаптер") {
      const conn = connectorType(name, art);
      if (conn) chars = upsertChar(chars, "Тип разъема", conn);
    }
    p.metadata = { ...p.metadata, chars };
    sparesUpdated += 1;
  }
}

writeConceptProducts(products);

const sections = readSections();
for (const s of sections) {
  if (s.id !== MODULAR_ID && s.id !== SPARES_ID) continue;
  const filters =
    s.id === MODULAR_ID
      ? ["brand", "price", "char:Вид оборудования", "char:Тип волокна"]
      : ["brand", "price", "char:Вид", "char:Тип разъема"];
  s.metadata = {
    ...s.metadata,
    selected_filters: filters,
  };
}
writeSections(sections);

console.log(
  JSON.stringify(
    {
      modularUpdated,
      sparesUpdated,
      modularKinds: Object.fromEntries(modularKinds),
      spareKinds: Object.fromEntries(spareKinds),
      filters: {
        [MODULAR_ID]: ["brand", "price", "char:Вид оборудования", "char:Тип волокна"],
        [SPARES_ID]: ["brand", "price", "char:Вид", "char:Тип разъема"],
      },
    },
    null,
    2,
  ),
);
