/**
 * EXFO optical power meters (section 491):
 * - one visible card per model (collapse PX1-PRO, PPM-352C variants)
 * - title «Измеритель оптической мощности EXFO {MODEL}» / PON title for PPM
 * - description + chars from exforus.ru HTML (dual layout)
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-power-meters-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  buildExfoModificationsHtml,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoPowerMeterDisplayName,
  powerMeterFamilyModel,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTION_PM = 491;
const SECTION_NAME = "Измерители оптической мощности";

/** Canonical exforus product pages by family model. */
const FAMILY_URL: Record<string, string> = {
  PX1: "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/exfo-opticheskiy-izmeritel-moshchnosti-px1/",
  "PPM-350D":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/exfo-izmeritel-moshchnosti-pon-ppm-350d/",
  "MPC-100":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/mpc-100-power-meter/",
  "FPM-300":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/exfo-fpm-300/",
  "FPM-600":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/exfo-fpm-600/",
  "PPM-350C":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/exfo-ppm-350c/",
};

/** Prefer these existing SKUs as the visible family card when collapsing variants. */
const CANONICAL_SKU_BY_FAMILY: Record<string, string> = {
  PX1: "920000-00275", // base PX1 (not PRO)
  "PPM-350C": "920000-00273", // EXFO-PPM-350C from exforus
};

const SUCCESSOR_NOTES: Record<string, string> = {
  "FPM-300":
    "<p><em>Модель FPM-300 снята с производства (EXFO, декабрь 2020). Актуальная замена — PX1 (Optical Power Expert).</em></p>",
  "FPM-600":
    "<p><em>Модель FPM-600 снята с производства (EXFO, декабрь 2020). Актуальная замена — PX1 (Optical Power Expert).</em></p>",
  "PPM-350C":
    "<p><em>Серия PPM-350C / PPM-352C снята с производства (EXFO, декабрь 2025). Актуальная замена — PPM-350D.</em></p>",
};

/** PX1 Optical Power Expert ordering (exfo.com spec sheet). */
const PX1_MOD_ROWS = [
  {
    model: "PX1-S",
    description: "Standard InGaAs, 10…−70 дБм, 11 калиброванных длин волн",
  },
  {
    model: "PX1-H",
    description: "High-power InGaAs, 26…−50 дБм, 11 калиброванных длин волн",
  },
  {
    model: "PX1-PRO-S",
    description: "PRO Standard — VFL 650 нм, 45 длин волн, auto-λ, 10…−70 дБм",
  },
  {
    model: "PX1-PRO-H",
    description: "PRO High-power — VFL 650 нм, 45 длин волн, auto-λ, 26…−50 дБм",
  },
];

/** PPM-350C series variants from catalog / SSD. */
const PPM_350C_MOD_ROWS = [
  {
    model: "PPM-350C",
    description: "PON power meter 1310/1490/1550 нм",
  },
  {
    model: "PPM-352C",
    description: "2 порта, extended range BPON/EPON/GPON FTTx",
  },
  {
    model: "PPM-352C-VFL",
    description: "2 порта + VFL 650 нм",
  },
];

function isExfoPowerMeter(p: ProductRaw): boolean {
  return (
    p.section_id === SECTION_PM &&
    String(p.vendor || p.metadata?.brand || "").toUpperCase() === "EXFO"
  );
}

function stateKey(articul: string): string {
  return `EXFO::${articul}`;
}

const htmlCache = new Map<string, string>();

async function loadPage(url: string): Promise<string> {
  const hit = htmlCache.get(url);
  if (hit != null) return hit;
  const html = await fetchTextWithCurlFallback(url);
  htmlCache.set(url, html);
  await new Promise((r) => setTimeout(r, 400));
  return html;
}

function resolveUrl(p: ProductRaw, family: string): string {
  if (FAMILY_URL[family]) return FAMILY_URL[family];
  const current = String(p.metadata?.url || "");
  if (/exforus\.ru/i.test(current) && !/seriya|series/i.test(current)) return current;
  return current;
}

function appendSuccessorNote(description: string, family: string): string {
  const note = SUCCESSOR_NOTES[family];
  if (!note) return description;
  if (/снята с производства|discontinued/i.test(description)) return description;
  return `${description}\n${note}`;
}

function stripModsBlock(description: string): string {
  return description
    .replace(
      /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(?:<table[\s\S]*?<\/table>)/gi,
      "",
    )
    .trim();
}

function ensureModsFromVariants(description: string, family: string): string {
  if (family === "PX1") {
    const body = stripModsBlock(description);
    const mods = buildExfoModificationsHtml(PX1_MOD_ROWS);
    return mods ? `${body}\n${mods}`.trim() : body;
  }
  if (family === "PPM-350C") {
    const body = stripModsBlock(description);
    const mods = buildExfoModificationsHtml(PPM_350C_MOD_ROWS);
    return mods ? `${body}\n${mods}`.trim() : body;
  }
  return description;
}

const products = readConceptProducts();
const state = readState();
const meters = products.filter(isExfoPowerMeter);

const byFamily = new Map<string, ProductRaw[]>();
for (const p of meters) {
  const family = powerMeterFamilyModel(p.metadata?.articul || "", p.name || "");
  const list = byFamily.get(family) || [];
  list.push(p);
  byFamily.set(family, list);
}

const hidden: string[] = [];
const renamed: Array<{ sku: string; from: string; to: string }> = [];
const contentLog: Array<{
  sku: string;
  family: string;
  chars: number;
  descLen: number;
  mods: boolean;
  url: string;
}> = [];

for (const [family, group] of byFamily) {
  const preferredSku = CANONICAL_SKU_BY_FAMILY[family];
  const canonical =
    (preferredSku && group.find((p) => p.sku === preferredSku)) ||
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

  const oldArt = String(canonical.metadata?.articul || "");
  const displayName = formatExfoPowerMeterDisplayName(family, canonical.name);
  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = SECTION_PM;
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
  let chars: ProductRaw["metadata"]["chars"] = [];

  try {
    const html = await loadPage(url);
    const extracted = extractExfoOtdrContentFromHtml(html);
    description = extracted.description;
    chars = extracted.chars;
  } catch (err) {
    console.error("fetch-fail", family, url, err);
  }

  if (!description || description.length < 80) {
    description = fallbackExfoDescription(displayName, family, SECTION_NAME);
  }
  description = ensureModsFromVariants(description, family);
  description = appendSuccessorNote(description, family);

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: SECTION_NAME,
    sections: [SECTION_PM],
    url,
    description,
    chars,
    updated: new Date().toISOString().replace("T", " ").slice(0, 19),
  };

  contentLog.push({
    sku: canonical.sku,
    family,
    chars: chars[0]?.items?.length || 0,
    descLen: description.length,
    mods: /доступн\w*\s+модификац|<table/i.test(description),
    url,
  });
}

writeConceptProducts(products);
writeState(state);

const visible = products.filter((p) => isExfoPowerMeter(p) && p.visible);
console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      visiblePowerMeters: visible.length,
      visibleNames: visible.map((p) => `${p.metadata?.articul} | ${p.name}`),
      hidden: hidden.length,
      hiddenSample: hidden,
      renamed,
      content: contentLog,
    },
    null,
    2,
  ),
);
