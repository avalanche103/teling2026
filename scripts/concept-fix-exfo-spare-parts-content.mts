/**
 * EXFO spare parts / accessories (section 685):
 * - one visible card per part number (no collapsing FOA/EUI variants)
 * - clean titles; description + chars from exforus.ru (dual layout)
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-spare-parts-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  enrichSparePartCharsFromText,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoSparePartDisplayName,
  sparePartFamilyModel,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTION_ID = 685;
const SECTION_NAME = "Запасные части приборов";

function isExfoSpare(p: ProductRaw): boolean {
  return (
    p.section_id === SECTION_ID &&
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
  await new Promise((r) => setTimeout(r, 350));
  return html;
}

const products = readConceptProducts();
const state = readState();
const parts = products.filter(isExfoSpare);

const renamed: Array<{ sku: string; from: string; to: string }> = [];
const contentLog: Array<{
  sku: string;
  family: string;
  chars: number;
  descLen: number;
  url: string;
}> = [];

for (const p of parts) {
  if (!p.visible) continue;

  const oldArt = String(p.metadata?.articul || "");
  const family = sparePartFamilyModel(oldArt, p.name || "");
  const displayName = formatExfoSparePartDisplayName(family, p.name || "");

  p.name = displayName;
  p.original_name = displayName;
  p.custom_name = null;
  p.visible = true;
  p.section_id = SECTION_ID;
  p.section_name = SECTION_NAME;

  if (oldArt.toUpperCase() !== family) {
    renamed.push({ sku: p.sku, from: oldArt, to: family });
    const oldKey = stateKey(oldArt);
    const newKey = stateKey(family);
    delete state.articulToSku[oldKey];
    delete state.articulToId[oldKey];
    delete state.articulToSku[oldArt];
    delete state.articulToId[oldArt];
    state.articulToSku[newKey] = p.sku;
    state.articulToId[newKey] = p.id;
    state.articulToSku[family] = p.sku;
    state.articulToId[family] = p.id;
  }

  const url = String(p.metadata?.url || "");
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

  if (!description || description.length < 60) {
    description = fallbackExfoDescription(displayName, family, SECTION_NAME);
  }

  const plain = `${description} ${p.name}`.replace(/<[^>]+>/g, " ");
  const baseItems = chars[0]?.items || [];
  // Always fill gaps (connector / polish / voltage); skips names already present.
  const enriched = enrichSparePartCharsFromText(plain, baseItems);
  chars =
    enriched.length > 0
      ? [{ name: "Характеристики", items: enriched }]
      : [];

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    p.metadata || {};
  p.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: SECTION_NAME,
    sections: [SECTION_ID],
    url,
    description,
    chars,
    updated: new Date().toISOString().replace("T", " ").slice(0, 19),
  };

  contentLog.push({
    sku: p.sku,
    family,
    chars: chars[0]?.items?.length || 0,
    descLen: description.length,
    url,
  });
}

writeConceptProducts(products);
writeState(state);

const visible = products.filter((p) => isExfoSpare(p) && p.visible);
console.log(
  JSON.stringify(
    {
      visible: visible.length,
      names: visible.map((p) => `${p.metadata?.articul} | ${p.name}`),
      renamed,
      content: contentLog,
    },
    null,
    2,
  ),
);
