/**
 * EXFO modular solutions (section 684):
 * - collapse OTDR SM/QUAD variants + FTB-1v2 / FTB-2 platform duplicates
 * - clean titles; description + chars from exforus (dual layout)
 * - mods tables; successor notes; platform↔module soputst links
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-modular-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  buildExfoModificationsHtml,
  EXFO_PLATFORM_MODULE_COMPAT,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoModularDisplayName,
  isExfoModularPlatform,
  modularFamilyModel,
  modularKind,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductCharGroup, ProductRaw } from "../lib/types";

const SECTION_ID = 684;
const SECTION_NAME = "Модульные решения";

const CANONICAL_SKU_BY_FAMILY: Record<string, string> = {
  "FTB-2": "920000-00150", // exforus
  "FTB-1V2": "920000-00171", // SC base
  "FTBX-720C": "920000-00143",
  "FTBX-730C": "920000-00158",
  "FTBX-735C": "920000-00165",
  "FTBX-750C": "920000-00169",
  "FTB-7600E": "920000-00147",
};

const SUCCESSOR_NOTES: Record<string, string> = {
  "FTB-1V2":
    "<p><em>Модель FTB-1v2 снята с производства (EXFO, май 2024). Актуальная замена — FTB-1 Pro (FTB-1v2 Pro).</em></p>",
  "FTB-500":
    "<p><em>Платформа FTB-500 — предыдущее поколение. Для новых проектов рассмотрите FTB-2 Pro / FTB-4 Pro.</em></p>",
  "FTB-7400E":
    "<p><em>Модуль FTB-7400E — предыдущее поколение. Актуальная линейка — FTBx-740C / FTBx-7xx.</em></p>",
  "FTB-7600E":
    "<p><em>Модуль FTB-7600E — предыдущее поколение. Актуальная линейка — FTBx-750C / FTBx-7xx.</em></p>",
};

const FAMILY_MOD_ROWS: Record<string, Array<{ model: string; description: string }>> = {
  "FTB-1V2": [
    { model: "FTB-1v2-SC", description: "1 слот, стандартная конфигурация" },
    { model: "FTB-1v2-PRO-SC", description: "Pro — расширенная поддержка транспортных модулей" },
  ],
  "FTB-2": [
    { model: "FTB-2", description: "2 слота, оптические модули FTBx / FTB-7xxx" },
    {
      model: "FTB-2 Pro",
      description: "Pro — оптика + транспорт 10G/100G (часть модулей может требовать HW upgrade)",
    },
  ],
  "FTBX-720C": [
    {
      model: "FTBx-720C-Q1-QUAD",
      description: "SM+MM QUAD 850/1300/1310/1550 нм, 27/29 и 36/35 дБ",
    },
    { model: "FTBx-720C-SM1", description: "SM 1310/1550 нм, 36/35 дБ" },
    {
      model: "FTBx-720C-SM2",
      description: "SM 1310/1550 нм (36/34 дБ) + filtered 1625 нм (34 дБ)",
    },
  ],
  "FTBX-730C": [
    { model: "FTBx-730C-SM1", description: "1310/1550 нм, 39/38 дБ" },
    {
      model: "FTBx-730C-SM2",
      description: "1310/1550 нм, 39/38 дБ + filtered 1625 нм, 39 дБ",
    },
    { model: "FTBx-730C-SM3", description: "1310/1550/1625 нм, 39/38/39 дБ" },
    { model: "FTBx-730C-SM6", description: "Filtered порт 1625 нм, 39 дБ" },
    { model: "FTBx-730C-SM7", description: "Filtered порт 1650 нм, 39 дБ" },
    {
      model: "FTBx-730C-SM8",
      description: "1310/1550 нм, 39/38 дБ + filtered 1650 нм, 39 дБ",
    },
  ],
  "FTBX-735C": [
    { model: "FTBx-735C-SM1", description: "1310/1550 нм, 42/41 дБ" },
    {
      model: "FTBx-735C-SM2",
      description: "1310/1550 нм, 42/41 дБ + filtered 1625 нм, 41 дБ",
    },
    { model: "FTBx-735C-SM3", description: "1310/1550/1625 нм, 42/41/41 дБ" },
    { model: "FTBx-735C-SM4", description: "1310/1490/1550 нм, 42/41/41 дБ" },
  ],
  "FTBX-750C": [
    { model: "FTBx-750C-SM1", description: "1310/1550 нм, 46/46 дБ" },
    { model: "FTBx-750C-SM3", description: "1310/1550/1625 нм, 45/45/45 дБ" },
  ],
  "FTB-7600E": [
    { model: "FTB-7600E-0023B", description: "SM 1310/1550 нм, 50/50 дБ" },
    { model: "FTB-7600E-0034B", description: "SM 1550/1625 нм, 50/48 дБ" },
  ],
};

function isExfoModular(p: ProductRaw): boolean {
  return (
    p.section_id === SECTION_ID &&
    String(p.vendor || p.metadata?.brand || "").toUpperCase() === "EXFO"
  );
}

function stateKey(articul: string): string {
  return `EXFO::${articul}`;
}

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

function stripModsBlock(description: string): string {
  return description
    .replace(
      /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(?:<table[\s\S]*?<\/table>)/gi,
      "",
    )
    .trim();
}

/** Drop scraped module inventory lists — shown in Compatible modules UI instead. */
function stripPlatformModuleInventory(html: string): string {
  let d = String(html || "");
  d = d.replace(
    /<p>\s*С полным списком поддерживаемых модулей[\s\S]*?<\/p>(?:\s*<p>\s*(?:FTBx?-[A-Z0-9][A-Z0-9().\/+\-\s]*|[12]|\+)\s*<\/p>)*/gi,
    "",
  );
  d = d.replace(
    /<p>\s*(?:FTBx?-[A-Z0-9][A-Z0-9().\/+\-\s]*|[12]|\+)\s*<\/p>\s*/gi,
    "",
  );
  return d.replace(/(?:<p>\s*<\/p>\s*)+/g, "").trim();
}

function ensureMods(description: string, family: string): string {
  const rows = FAMILY_MOD_ROWS[family];
  if (!rows?.length) return description;
  const body = stripModsBlock(description);
  const mods = buildExfoModificationsHtml(rows);
  return mods ? `${body}\n${mods}`.trim() : body;
}

function appendSuccessorNote(description: string, family: string): string {
  const note = SUCCESSOR_NOTES[family];
  if (!note) return description;
  if (/снята с производства|предыдущее поколение|discontinued/i.test(description)) {
    return description;
  }
  return `${description}\n${note}`;
}

const htmlCache = new Map<string, string>();

async function loadPage(url: string): Promise<string> {
  const hit = htmlCache.get(url);
  if (hit != null) return hit;
  const html = await fetchTextWithCurlFallback(url);
  htmlCache.set(url, html);
  await new Promise((r) => setTimeout(r, 350));
  return html;
}

function resolveUrl(p: ProductRaw, _family: string): string {
  const current = String(p.metadata?.url || "");
  if (/exforus\.ru/i.test(current) && !/seriya|series/i.test(current)) return current;
  // Prefer any sibling in family with exforus URL when collapsing.
  return current;
}

const products = readConceptProducts();
const state = readState();
const modular = products.filter(isExfoModular);

const byFamily = new Map<string, ProductRaw[]>();
for (const p of modular) {
  const family = modularFamilyModel(p.metadata?.articul || "", p.name || "");
  const list = byFamily.get(family) || [];
  list.push(p);
  byFamily.set(family, list);
}

const hidden: string[] = [];
const renamed: Array<{ sku: string; from: string; to: string }> = [];
const contentLog: Array<{
  sku: string;
  family: string;
  kind: string;
  chars: number;
  descLen: number;
  mods: boolean;
  url: string;
}> = [];

const familyToSku = new Map<string, string>();

for (const [family, group] of byFamily) {
  // Prefer exforus URL among candidates when picking canonical.
  const preferredSku = CANONICAL_SKU_BY_FAMILY[family];
  const withExforus = group.filter((p) => /exforus\.ru/i.test(String(p.metadata?.url || "")));
  const canonical =
    (preferredSku && group.find((p) => p.sku === preferredSku)) ||
    withExforus.find((p) => p.visible) ||
    group.find((p) => p.visible) ||
    group[0];
  if (!canonical) continue;

  for (const p of group) {
    if (p.id === canonical.id) continue;
    p.visible = false;
    const { import_status: _drop, ...rest } = p.metadata || {};
    p.metadata = {
      ...rest,
      absent_from_price: true,
      updated: new Date().toISOString().replace("T", " ").slice(0, 19),
    };
    hidden.push(`${p.sku} (${p.metadata.articul}) → hide under ${family}`);
  }

  // If canonical lacks exforus URL, borrow from a hidden sibling.
  const siblingUrl = group
    .map((p) => String(p.metadata?.url || ""))
    .find((u) => /exforus\.ru/i.test(u));
  if (siblingUrl && !/exforus\.ru/i.test(String(canonical.metadata?.url || ""))) {
    canonical.metadata = { ...canonical.metadata, url: siblingUrl };
  }

  const oldArt = String(canonical.metadata?.articul || "");
  const displayName = formatExfoModularDisplayName(family, canonical.name);
  const kind = modularKind(displayName, family);

  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = SECTION_ID;
  canonical.section_name = SECTION_NAME;

  if (oldArt.toUpperCase() !== family) {
    renamed.push({ sku: canonical.sku, from: oldArt, to: family });
    const oldKey = stateKey(oldArt);
    const newKey = stateKey(family);
    delete state.articulToSku[oldKey];
    delete state.articulToId[oldKey];
    delete state.articulToSku[oldArt];
    delete state.articulToId[oldArt];
    state.articulToSku[newKey] = canonical.sku;
    state.articulToId[newKey] = canonical.id;
    state.articulToSku[family] = canonical.sku;
    state.articulToId[family] = canonical.id;
  }

  const url = resolveUrl(canonical, family);
  let description = "";
  let chars: ProductCharGroup[] = [];

  try {
    if (url) {
      const html = await loadPage(url);
      const extracted = extractExfoOtdrContentFromHtml(html);
      description = extracted.description;
      chars = extracted.chars;
    }
  } catch (err) {
    console.error("fetch-fail", family, url, err);
  }

  if (!description || description.length < 80) {
    description = fallbackExfoDescription(displayName, family, SECTION_NAME);
  }
  if (isExfoModularPlatform(family, displayName)) {
    description = stripPlatformModuleInventory(description);
  }
  description = ensureMods(description, family);
  description = appendSuccessorNote(description, family);

  chars = upsertChar(chars, "Вид оборудования", kind);
  const fiber = fiberType(
    `${displayName} ${group.map((g) => g.name).join(" ")}`,
    family,
  );
  if (fiber) chars = upsertChar(chars, "Тип волокна", fiber);

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: SECTION_NAME,
    sections: [SECTION_ID],
    url,
    description,
    chars,
    soputst: [],
    updated: new Date().toISOString().replace("T", " ").slice(0, 19),
  };

  familyToSku.set(family, canonical.sku);

  contentLog.push({
    sku: canonical.sku,
    family,
    kind,
    chars: chars[0]?.items?.length || 0,
    descLen: description.length,
    mods: /доступн\w*\s+модификац|<table/i.test(description),
    url,
  });
}

// Wire platform ↔ module soputst (SKU) both ways.
const platformFamilies = Object.keys(EXFO_PLATFORM_MODULE_COMPAT);
for (const platform of platformFamilies) {
  const platformSku = familyToSku.get(platform);
  if (!platformSku) continue;
  const moduleSkus = (EXFO_PLATFORM_MODULE_COMPAT[platform] || [])
    .map((modFamily) => familyToSku.get(modFamily))
    .filter((sku): sku is string => Boolean(sku) && sku !== platformSku);

  const platformProduct = products.find((p) => p.sku === platformSku);
  if (platformProduct?.metadata) {
    platformProduct.metadata = {
      ...platformProduct.metadata,
      soputst: [...new Set(moduleSkus)],
    };
  }

  for (const modFamily of EXFO_PLATFORM_MODULE_COMPAT[platform] || []) {
    const modSku = familyToSku.get(modFamily);
    if (!modSku || modSku === platformSku) continue;
    const modProduct = products.find((p) => p.sku === modSku);
    if (!modProduct?.metadata) continue;
    const existing = Array.isArray(modProduct.metadata.soputst)
      ? modProduct.metadata.soputst
      : [];
    if (!existing.includes(platformSku)) {
      modProduct.metadata = {
        ...modProduct.metadata,
        soputst: [...existing, platformSku],
      };
    }
  }
}

writeConceptProducts(products);
writeState(state);

const visible = products.filter((p) => isExfoModular(p) && p.visible);
console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      visible: visible.length,
      names: visible.map(
        (p) =>
          `${p.metadata?.articul} | ${modularKind(p.name, String(p.metadata?.articul || ""))} | soputst=${(p.metadata?.soputst || []).length} | ${p.name}`,
      ),
      hidden: hidden.length,
      hiddenSample: hidden,
      renamed,
      content: contentLog,
      platforms: visible
        .filter((p) => isExfoModularPlatform(String(p.metadata?.articul || ""), p.name))
        .map((p) => ({
          family: p.metadata?.articul,
          soputst: p.metadata?.soputst,
        })),
    },
    null,
    2,
  ),
);
