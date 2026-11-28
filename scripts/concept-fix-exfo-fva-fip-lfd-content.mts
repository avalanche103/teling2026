/**
 * EXFO attenuators (494), live-fiber detectors (495), inspection scopes (496):
 * - one visible card per model family
 * - clean titles; description + chars from exforus (dual layout)
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-fva-fip-lfd-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  buildExfoModificationsHtml,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  fieldAccessoryFamilyModel,
  formatExfoFieldAccessoryDisplayName,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTIONS = new Set([494, 495, 496]);

const SECTION_NAMES: Record<number, string> = {
  494: "Аттенюаторы оптические",
  495: "Детекторы активных волокон",
  496: "Микроскопы и видеомикроскопы",
};

const FAMILY_SECTION: Record<string, number> = {
  "FVA-600": 494,
  "LFD-200": 495,
  "LFD-300B": 495,
  "FIP-200": 496,
  "FIP-410B": 496,
  "FIP-420B": 496,
  "FIP-430B": 496,
  "FIP-425B": 496,
  "FIP-435B": 496,
};

const FAMILY_URL: Record<string, string> = {
  "FVA-600":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-opticheskikh-vozvratnykh-poter-orl-attenyuatory-i-peregovornye-ustroystva/exfo-fva-600/",
  "LFD-200":
    "https://exforus.ru/product/polevoe-oborudovanie/identifikatory-aktivnogo-volokna/exfo-lfd-200/",
  "LFD-300B":
    "https://exforus.ru/product/polevoe-oborudovanie/identifikatory-aktivnogo-volokna/exfo-lfd-300/",
  "FIP-200":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/pribor-dlya-proverki-razemov-exfo-fip-200/",
  "FIP-410B":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/tsifrovoy-usb-videomikroskop-exfo-fip-410b/",
  "FIP-420B":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/tsifrovoy-usb-videomikroskop-exfo-fip-420b/",
  "FIP-430B":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/tsifrovoy-usb-videomikroskop-exfo-fip-430b/",
  "FIP-425B":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/besprovodnoy-mikroskop-exfo-fip-425b/",
  "FIP-435B":
    "https://exforus.ru/product/polevoe-oborudovanie/videomikroskopy/besprovodnoy-mikroskop-exfo-fip-435b/",
};

const CANONICAL_SKU: Record<string, string> = {
  "FVA-600": "920000-00263",
  "LFD-200": "920000-00265",
  "LFD-300B": "920000-00266",
  "FIP-410B": "920000-00209",
};

const LFD_200_MOD_ROWS = [
  {
    model: "LFD-200",
    description: "Live fiber detector — базовая модель",
  },
  {
    model: "LFD-202",
    description: "Диапазон мощности 0…−40 дБм",
  },
  {
    model: "LFD-202E",
    description: "Extended range +23…−50 дБм",
  },
];

const LFD_300B_MOD_ROWS = [
  {
    model: "LFD-300B",
    description: "Live fiber identifier (FiberFinder™)",
  },
  {
    model: "TG-300B",
    description: "Tone generator — пара к LFD-300B для поиска тёмных волокон",
  },
];

function isTarget(p: ProductRaw): boolean {
  return (
    SECTIONS.has(Number(p.section_id)) &&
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
    family === "LFD-200"
      ? LFD_200_MOD_ROWS
      : family === "LFD-300B"
        ? LFD_300B_MOD_ROWS
        : null;
  if (!rows) return description;
  const body = stripModsBlock(description);
  const mods = buildExfoModificationsHtml(rows);
  return mods ? `${body}\n${mods}`.trim() : body;
}

const products = readConceptProducts();
const state = readState();
const items = products.filter(isTarget);

const byFamily = new Map<string, ProductRaw[]>();
for (const p of items) {
  const family = fieldAccessoryFamilyModel(p.metadata?.articul || "", p.name || "");
  const list = byFamily.get(family) || [];
  list.push(p);
  byFamily.set(family, list);
}

const hidden: string[] = [];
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
  const preferredSku = CANONICAL_SKU[family];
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

  const sectionId = FAMILY_SECTION[family] || Number(canonical.section_id);
  const sectionName = SECTION_NAMES[sectionId] || String(canonical.section_name || "");
  const oldArt = String(canonical.metadata?.articul || "");
  const displayName = formatExfoFieldAccessoryDisplayName(family, canonical.name);

  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = sectionId;
  canonical.section_name = sectionName;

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
    description = fallbackExfoDescription(displayName, family, sectionName);
  }
  description = ensureMods(description, family);

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: sectionName,
    sections: [sectionId],
    url,
    description,
    chars,
    updated: new Date().toISOString().replace("T", " ").slice(0, 19),
  };

  contentLog.push({
    sku: canonical.sku,
    family,
    section: sectionId,
    chars: chars[0]?.items?.length || 0,
    descLen: description.length,
    mods: /доступн\w*\s+модификац|<table/i.test(description),
    url,
  });
}

writeConceptProducts(products);
writeState(state);

const visible = products.filter((p) => isTarget(p) && p.visible);
console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      visible: visible.map(
        (p) => `${p.section_id} | ${p.metadata?.articul} | ${p.name}`,
      ),
      hidden,
      renamed,
      content: contentLog,
    },
    null,
    2,
  ),
);
