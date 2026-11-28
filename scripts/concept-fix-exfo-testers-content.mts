/**
 * EXFO optical testers (section 490):
 * - one visible card per model (collapse MAX-945 SM/QUAD variants)
 * - title «Оптический тестер EXFO {MODEL}» / мультиметр OX1 / FiberBasix set
 * - description + chars from exforus.ru HTML (dual layout)
 *
 * Usage: npx --yes tsx scripts/concept-fix-exfo-testers-content.mts
 */
import { fetchTextWithCurlFallback } from "../lib/microinform/http-fetch";
import {
  buildExfoModificationsHtml,
  extractExfoOtdrContentFromHtml,
  fallbackExfoDescription,
  formatExfoTesterDisplayName,
  testerFamilyModel,
} from "../lib/concept/exfo-content";
import {
  readConceptProducts,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductRaw } from "../lib/types";

const SECTION_TESTERS = 490;
const SECTION_NAME = "Тестеры оптические";

/** Canonical exforus product pages by family model. */
const FAMILY_URL: Record<string, string> = {
  "MAX-945":
    "https://exforus.ru/product/polevoe-oborudovanie/opticheskie-testery/maxtester-945-opticheskiy-tester-dlya-sertifikatsii/",
  "MAX-940":
    "https://exforus.ru/product/polevoe-oborudovanie/opticheskie-testery/exfo-opticheskiy-tester-max-940-max-945-telco-olts/",
  "FOT-300":
    "https://exforus.ru/product/polevoe-oborudovanie/opticheskie-testery/exfo-fot-300/",
  "FOT-600":
    "https://exforus.ru/product/polevoe-oborudovanie/opticheskie-testery/exfo-fot-600/",
  OX1: "https://exforus.ru/product/polevoe-oborudovanie/reflektometry/exfo-opticheskiy-multimetr-optical-xplorer-ox1/",
  "FIBERBASIX-50":
    "https://exforus.ru/product/polevoe-oborudovanie/izmeriteli-moshchnosti/nabor-portativnykh-testerov-fiberbasix-50/",
};

/** Prefer these existing SKUs as the visible family card when collapsing variants. */
const CANONICAL_SKU_BY_FAMILY: Record<string, string> = {
  "MAX-945": "920000-00145", // was SM1
};

const MAX_940_SUCCESSOR_NOTE =
  "<p><em>Модель MAX-940 снята с производства (EXFO, июль 2023). Актуальная замена — MAX-945.</em></p>";

const MAX_940_FALLBACK_HTML = [
  "<p>Оптический тестер EXFO MAX-940 (MaxTester 940 Telco OLTS) — портативный прибор для измерения вносимых потерь (IL) и длины волоконно-оптической линии на длинах волн 1310/1550 нм.</p>",
  "<p>7-дюймовый сенсорный экран, встроенный измеритель мощности, опциональный VFL, поддержка инспекционных зондов FIP-400B и автоматический режим двустороннего тестирования при работе парой устройств.</p>",
  "<p>Самая простая модель линейки MAX-940/945: измеряет IL и протяжённость линии (без ORL). Для сертификации с ORL и QUAD-конфигурациями используйте MAX-945.</p>",
].join("\n");

function isExfoTester(p: ProductRaw): boolean {
  return (
    p.section_id === SECTION_TESTERS &&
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
  if (family !== "MAX-940") return description;
  if (/снята с производства|discontinued/i.test(description)) return description;
  return `${description}\n${MAX_940_SUCCESSOR_NOTE}`;
}

/** Stable MAX-945 configs from collapsed SSD SKUs (exfo.com / price list). */
const MAX_945_MOD_ROWS = [
  {
    model: "MAX-945-SM1",
    description: "Singlemode 1310/1550 nm, InGaAs",
  },
  {
    model: "MAX-945-SM3",
    description: "Singlemode 1310/1550/1625 nm, InGaAs",
  },
  {
    model: "MAX-945-SM4",
    description: "Singlemode 1310/1490/1550 nm, InGaAs",
  },
  {
    model: "MAX-945-ICERT-Q1-QUAD",
    description: "Fiber Certifier QUAD 850/1300/1310/1550 nm, InGaAs",
  },
];

/** OX1 / OX1-PRO ordering options (exfo.com Optical Explorer spec sheet). */
const OX1_MOD_ROWS = [
  {
    model: "OX1-I",
    description: "Installation — 1310/1550 нм (тёмное волокно)",
  },
  {
    model: "OX1-M",
    description: "Maintenance — 1650 нм filtered (активное волокно)",
  },
  {
    model: "OX1-PRO-I",
    description:
      "PRO Installation — 1310/1550 нм, Click-Out, Link Mapper",
  },
  {
    model: "OX1-PRO-M",
    description:
      "PRO Maintenance — 1650 нм filtered, Click-Out, Link Mapper",
  },
  {
    model: "OX1-PRO-MI",
    description:
      "PRO Installation + Maintenance — 1310/1550/1650 нм, Click-Out, Link Mapper",
  },
  {
    model: "OX1-PRO-M-PPM",
    description:
      "PRO Maintenance — 1650 нм + inline dual-band PON power checker, Click-Out, Link Mapper",
  },
];

function stripModsBlock(description: string): string {
  return description
    .replace(
      /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(?:<table[\s\S]*?<\/table>)/gi,
      "",
    )
    .trim();
}

function ensureModsFromVariants(
  description: string,
  family: string,
  group: ProductRaw[],
): string {
  if (family === "MAX-945") {
    const body = stripModsBlock(description);
    const mods = buildExfoModificationsHtml(MAX_945_MOD_ROWS);
    return mods ? `${body}\n${mods}`.trim() : body;
  }
  if (family === "OX1") {
    const body = stripModsBlock(description);
    const mods = buildExfoModificationsHtml(OX1_MOD_ROWS);
    return mods ? `${body}\n${mods}`.trim() : body;
  }
  if (family === "MAX-940") {
    // Telco page mixes 940/945 layout chrome into tables — use a clean single row.
    const body = stripModsBlock(description);
    const mods = buildExfoModificationsHtml([
      {
        model: "MAX-940-SM1",
        description: "Singlemode 1310/1550 nm, InGaAs — IL и длина линии",
      },
    ]);
    return mods ? `${body}\n${mods}`.trim() : body;
  }
  if (/доступн\w*\s+модификац|<table/i.test(description)) return description;
  if (group.length < 2) return description;
  const rows = group.map((p) => ({
    model: String(p.metadata?.articul || p.sku),
    description: String(p.name || p.metadata?.articul || "").replace(/\s+/g, " ").trim(),
  }));
  rows.sort((a, b) => a.model.localeCompare(b.model));
  const mods = buildExfoModificationsHtml(rows);
  if (!mods) return description;
  return `${description}\n${mods}`.trim();
}

const products = readConceptProducts();
const state = readState();
const testers = products.filter(isExfoTester);

// Group by family model
const byFamily = new Map<string, ProductRaw[]>();
for (const p of testers) {
  const family = testerFamilyModel(p.metadata?.articul || "", p.name || "");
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
  // Junk SKUs like FOT-602X-… stay hidden and do not become family cards.
  if (/^FOT-602/i.test(family) && !group.some((p) => p.visible)) {
    continue;
  }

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
  const displayName = formatExfoTesterDisplayName(family, canonical.name);
  canonical.name = displayName;
  canonical.original_name = displayName;
  canonical.custom_name = null;
  canonical.visible = true;
  canonical.section_id = SECTION_TESTERS;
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
  // Telco page wraps prose+SKUs in one table — always use curated copy for MAX-940.
  if (family === "MAX-940") {
    description = MAX_940_FALLBACK_HTML;
  }
  description = ensureModsFromVariants(description, family, group);
  description = appendSuccessorNote(description, family);

  const { import_status: _st, absent_from_price: _ab, ...metaRest } =
    canonical.metadata || {};
  canonical.metadata = {
    ...metaRest,
    articul: family,
    brand: "EXFO",
    type: SECTION_NAME,
    sections: [SECTION_TESTERS],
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

const visible = products.filter((p) => isExfoTester(p) && p.visible);
console.log(
  JSON.stringify(
    {
      families: byFamily.size,
      visibleTesters: visible.length,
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
