/**
 * EXFO reflectometers (section 489):
 * - one visible card per model (collapse C-series SM/QUAD variants)
 * - title «Оптический рефлектометр EXFO {MODEL}»
 * - description + chars from exforus.ru HTML (dual layout)
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-otdr-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoOtdrDisplayName,
  otdrFamilyModel,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTION_OTDR = 489;

/** Canonical exforus product pages by family model. */
const FAMILY_URL: Record<string, string> = {
  "MAX-715D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-715d/",
  "MAX-720D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-720d/",
  "MAX-730D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-730d/",
  "MAX-735D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-735d/",
  "MAX-740C":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-740c/",
  "MAX-720C":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-720c/",
  "MAX-730C":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-max-730c/",
  "FTB-LITE-720D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/ftb-lite-720d-opticheskiy-reflektometr/",
  "FTB-LITE-730D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/opticheskiy-reflektometr-ftb-lite-730d/",
  "FTB-LITE-735D":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/ftb-lite-735d-opticheskiy-reflektometr-dlya-fttx-pon-setey/",
  "FTB-LITE-750C":
    "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/ftb-lite-750c-opticheskiy-reflektometr-dlya-magistralnykh-liniy/",
};

/** Prefer these existing SKUs as the visible family card when collapsing variants. */
const CANONICAL_SKU_BY_FAMILY: Record<string, string> = {
  "MAX-720C": "920000-00140", // was SM1-XX
  "MAX-730C": "920000-00152", // was SM1-XX
};

function isExfoOtdr(p: ProductRaw): boolean {
  return (
    p.section_id === SECTION_OTDR &&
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

const products = readConceptProducts();
const state = readState();
const otdrs = products.filter(isExfoOtdr);

// Group by family model
const byFamily = new Map<string, ProductRaw[]>();
for (const p of otdrs) {
  const family = otdrFamilyModel(p.metadata?.articul || "", p.name || "");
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
  const displayName = formatExfoOtdrDisplayName(family, canonical.name);
  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = SECTION_OTDR;
  canonical.section_name = "Рефлектометры оптические";

  if (oldArt.toUpperCase() !== family) {
    renamed.push({ sku: canonical.sku, from: oldArt, to: family });
    // Remap state so later apply keeps this card.
    const oldKey = stateKey(oldArt);
    const newKey = stateKey(family);
    delete state.articulToSku[oldKey];
    delete state.articulToId[oldKey];
    // Also clear bare articul keys if present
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
    description = fallbackExfoDescription(displayName, family, "Рефлектометры оптические");
  }

  const { import_status: _st, absent_from_price: _ab, ...metaRest } = canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: "Рефлектометры оптические",
    sections: [SECTION_OTDR],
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

const visible = products.filter((p) => isExfoOtdr(p) && p.visible);
console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      visibleOtdr: visible.length,
      hidden: hidden.length,
      hiddenSample: hidden,
      renamed,
      content: contentLog,
    },
    null,
    2,
  ),
);
