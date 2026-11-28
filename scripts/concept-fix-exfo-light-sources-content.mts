/**
 * EXFO light sources (492) + visual fault locators (493):
 * - move FLS-240 from 492 → 493
 * - one visible card per model; clean titles; chars + mods from exforus
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-light-sources-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  buildExfoModificationsHtml,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoLightSourceDisplayName,
  isExfoVflModel,
  lightSourceFamilyModel,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTION_OL = 492;
const SECTION_OL_NAME = "Источники оптического излучения";
const SECTION_VFL = 493;
const SECTION_VFL_NAME = "Источники видимого излучения";

const FAMILY_URL: Record<string, string> = {
  "FLS-140":
    "https://exforus.ru/product/polevoe-oborudovanie/istochniki-izlucheniya/exfo-detektor-povrezhdeniy-fls-140/",
  "FLS-240":
    "https://exforus.ru/product/polevoe-oborudovanie/istochniki-izlucheniya/exfo-fls-240/",
  "FLS-300":
    "https://exforus.ru/product/polevoe-oborudovanie/istochniki-izlucheniya/exfo-fls-300/",
  "FLS-600":
    "https://exforus.ru/product/polevoe-oborudovanie/istochniki-izlucheniya/exfo-fls-600/",
  "FLS-5800A":
    "https://exforus.ru/product/polevoe-oborudovanie/analizatory-dispersiy/exfo-fls-5800a/",
};

const FLS_300_MOD_ROWS = [
  {
    model: "FLS-300-23BL",
    description: "Laser 1310/1550 нм (SM 9/125 µm)",
  },
  {
    model: "FLS-300-12D-23BL",
    description: "LED 850/1300 нм (MM) + laser 1310/1550 нм (SM), два порта",
  },
];

const FLS_600_MOD_ROWS = [
  {
    model: "FLS-600-12D",
    description: "LED 850/1300 нм (MM 62.5/125 µm)",
  },
  {
    model: "FLS-600-23BL",
    description: "Laser 1310/1550 нм (SM)",
  },
  {
    model: "FLS-600-234BL",
    description: "Laser 1310/1550/1625 нм (SM)",
  },
  {
    model: "FLS-600-235BL",
    description: "Laser 1310/1490/1550 нм (SM)",
  },
  {
    model: "FLS-600-12D-23BL",
    description: "LED 850/1300 нм + laser 1310/1550 нм, два порта",
  },
];

const FLS_5800A_NOTE =
  "<p><em>Модель FLS-5800A снята с производства. Актуальная замена — FLS-5800B (CD/PMD analyzer source).</em></p>";

function isExfoLightSourceProduct(p: ProductRaw): boolean {
  const brand = String(p.vendor || p.metadata?.brand || "").toUpperCase();
  if (brand !== "EXFO") return false;
  if (p.section_id === SECTION_OL || p.section_id === SECTION_VFL) return true;
  const art = String(p.metadata?.articul || "");
  return /^FLS-/i.test(art) || /FLS-\d/i.test(p.name || "");
}

function targetSection(family: string): { id: number; name: string } {
  if (isExfoVflModel(family)) {
    return { id: SECTION_VFL, name: SECTION_VFL_NAME };
  }
  return { id: SECTION_OL, name: SECTION_OL_NAME };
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

function stripModsBlock(description: string): string {
  return description
    .replace(
      /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(?:<table[\s\S]*?<\/table>)/gi,
      "",
    )
    .trim();
}

function ensureMods(description: string, family: string): string {
  const rows =
    family === "FLS-300"
      ? FLS_300_MOD_ROWS
      : family === "FLS-600"
        ? FLS_600_MOD_ROWS
        : null;
  if (!rows) return description;
  const body = stripModsBlock(description);
  const mods = buildExfoModificationsHtml(rows);
  return mods ? `${body}\n${mods}`.trim() : body;
}

function appendSuccessorNote(description: string, family: string): string {
  if (family !== "FLS-5800A") return description;
  if (/снята с производства|discontinued/i.test(description)) return description;
  return `${description}\n${FLS_5800A_NOTE}`;
}

const products = readConceptProducts();
const state = readState();
const sources = products.filter(isExfoLightSourceProduct);

const byFamily = new Map<string, ProductRaw[]>();
for (const p of sources) {
  const family = lightSourceFamilyModel(p.metadata?.articul || "", p.name || "");
  const list = byFamily.get(family) || [];
  list.push(p);
  byFamily.set(family, list);
}

const moved: string[] = [];
const renamed: Array<{ sku: string; from: string; to: string }> = [];
const contentLog: Array<{
  sku: string;
  family: string;
  section: number;
  chars: number;
  descLen: number;
  mods: boolean;
  url: string;
}> = [];

for (const [family, group] of byFamily) {
  const canonical = group.find((p) => p.visible) || group[0];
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
  }

  const section = targetSection(family);
  const oldArt = String(canonical.metadata?.articul || "");
  const oldSec = canonical.section_id;
  const displayName = formatExfoLightSourceDisplayName(family, canonical.name);

  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = section.id;
  canonical.section_name = section.name;

  if (oldSec !== section.id) {
    moved.push(`${canonical.sku} ${family}: ${oldSec} → ${section.id}`);
  }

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
    description = fallbackExfoDescription(displayName, family, section.name);
  }
  description = ensureMods(description, family);
  description = appendSuccessorNote(description, family);

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: section.name,
    sections: [section.id],
    url,
    description,
    chars,
    updated: new Date().toISOString().replace("T", " ").slice(0, 19),
  };

  contentLog.push({
    sku: canonical.sku,
    family,
    section: section.id,
    chars: chars[0]?.items?.length || 0,
    descLen: description.length,
    mods: /доступн\w*\s+модификац|<table/i.test(description),
    url,
  });
}

writeConceptProducts(products);
writeState(state);

const visible492 = products.filter(
  (p) => isExfoLightSourceProduct(p) && p.visible && p.section_id === SECTION_OL,
);
const visible493 = products.filter(
  (p) => isExfoLightSourceProduct(p) && p.visible && p.section_id === SECTION_VFL,
);

console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      moved,
      renamed,
      visible492: visible492.map((p) => `${p.metadata?.articul} | ${p.name}`),
      visible493: visible493.map((p) => `${p.metadata?.articul} | ${p.name}`),
      content: contentLog,
    },
    null,
    2,
  ),
);
