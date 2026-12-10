import * as cheerio from "cheerio";
import {
  getAllProductSkus,
  getProductBySku,
  getProductSummaryBySku,
  searchProductsPaged,
} from "@/lib/data";
import type { NewsItem, ProductSummary } from "@/lib/types";
import { normalizeNewsUrl } from "./normalize";

const MAX_RELATED = 8;

/** Token class: ASCII word chars + Cyrillic (JS \\w is ASCII-only without /u). */
const T = "A-Za-zА-Яа-яЁё0-9";
const MODEL_PATTERNS: RegExp[] = [
  new RegExp(`\\bDIS-[${T}./-]+`, "gi"),
  new RegExp(`\\bDXS-[${T}./-]+`, "gi"),
  new RegExp(`\\bDGS-[${T}./-]+`, "gi"),
  new RegExp(`\\bDES-[${T}./-]+`, "gi"),
  new RegExp(`\\bKIWI-?\\d[${T}./-]*`, "gi"),
  new RegExp(`МТОК[-${T}./]*`, "gi"),
  new RegExp(`МТО-[${T}./]+`, "gi"),
  new RegExp(`МПО-[${T}./]+`, "gi"),
  new RegExp(`ЛЮ-[${T}./]+`, "gi"),
  new RegExp(`\\bLYU-[${T}./-]+`, "gi"),
  new RegExp(`\\bNPort[-\\s]?\\d[${T}./-]*`, "gi"),
  new RegExp(`\\bUC-[${T}./-]+`, "gi"),
  new RegExp(`\\bEDS-[${T}./-]+`, "gi"),
];

function extractLocalProductSkus(html: string): string[] {
  if (!html) return [];
  const out: string[] = [];
  const re = /\/product\/([^"'?\s#]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      out.push(decodeURIComponent(m[1]));
    } catch {
      out.push(m[1]);
    }
  }
  return out;
}

function normalizeMatchUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  try {
    const url = new URL(value);
    url.hash = "";
    url.hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
    let pathname = url.pathname;
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    url.pathname = pathname;
    url.search = "";
    return url.toString().toLowerCase();
  } catch {
    return normalizeNewsUrl(value);
  }
}

function pathTail(raw: string): string {
  try {
    const url = new URL(raw);
    const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    return (parts[parts.length - 1] || "").toLowerCase();
  } catch {
    return "";
  }
}

type UrlIndex = {
  byExact: Map<string, string>;
  byTail: Map<string, string>;
};

let _urlIndex: UrlIndex | null = null;

function buildUrlIndex(): UrlIndex {
  if (_urlIndex) return _urlIndex;
  const byExact = new Map<string, string>();
  const byTail = new Map<string, string>();

  for (const sku of getAllProductSkus()) {
    const product = getProductBySku(sku);
    if (!product?.externalUrl) continue;
    const key = normalizeMatchUrl(product.externalUrl);
    if (key) byExact.set(key, sku);
    const tail = pathTail(product.externalUrl);
    if (tail && tail.length >= 6) {
      if (!byTail.has(tail)) byTail.set(tail, sku);
    }
  }

  // Also index raw metadata via summaries — getProductBySku has externalUrl.
  _urlIndex = { byExact, byTail };
  return _urlIndex;
}

/** Reset cached URL index (after catalog reload in long-lived processes). */
export function resetNewsProductUrlIndex(): void {
  _urlIndex = null;
}

function extractHrefs(html: string): string[] {
  if (!html) return [];
  const $ = cheerio.load(`<div id="r">${html}</div>`);
  const out: string[] = [];
  $("#r a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (href && !href.startsWith("#") && !href.toLowerCase().startsWith("mailto:")) {
      out.push(href);
    }
  });
  return out;
}

function extractModels(...texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const re of MODEL_PATTERNS) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        const token = m[0].replace(/\s+/g, " ").trim();
        if (token.length >= 4) found.add(token);
      }
    }
  }
  return [...found];
}

function brandSearchHints(brand: string): string[] {
  const b = brand.trim();
  if (!b) return [];
  if (/d-?link/i.test(b)) return ["D-Link", "DLink"];
  if (/ссд|ssd/i.test(b)) return ["ССД", "SSD"];
  if (/лан\s*юнион|lan\s*union/i.test(b)) return ["Lan Union", "Лан Юнион"];
  if (/кивитех|kiwi/i.test(b)) return ["Кивитех", "KIWI", "Kiwitech"];
  if (/exfo/i.test(b)) return ["EXFO"];
  if (/moxa/i.test(b)) return ["MOXA", "Moxa"];
  return [b];
}

function matchSkuFromHref(href: string, index: UrlIndex): string | null {
  const key = normalizeMatchUrl(href);
  if (key && index.byExact.has(key)) return index.byExact.get(key)!;
  const tail = pathTail(href);
  if (tail && index.byTail.has(tail)) return index.byTail.get(tail)!;
  return null;
}

/**
 * Resolve catalog SKUs mentioned in a news item (links + model tokens).
 * Returns up to 8 unique visible SKUs.
 */
export function resolveNewsRelatedSkus(item: Pick<NewsItem, "title" | "summary" | "bodyHtml" | "brand">): string[] {
  const index = buildUrlIndex();
  const ordered: string[] = [];
  const seen = new Set<string>();

  const push = (sku: string | null | undefined) => {
    const value = (sku || "").trim();
    if (!value || seen.has(value)) return;
    if (!getProductSummaryBySku(value)) return;
    seen.add(value);
    ordered.push(value);
  };

  // Already-rewritten catalog links (from a previous enrich pass).
  for (const sku of extractLocalProductSkus(item.bodyHtml || "")) {
    if (ordered.length >= MAX_RELATED) break;
    push(sku);
  }

  for (const href of extractHrefs(item.bodyHtml || "")) {
    if (ordered.length >= MAX_RELATED) break;
    if (/^\/product\//i.test(href)) continue;
    push(matchSkuFromHref(href, index));
  }

  const models = extractModels(item.title || "", item.summary || "", item.bodyHtml || "");
  const brandHints = brandSearchHints(item.brand || "");

  const normalizeToken = (value: string) =>
    value.toLowerCase().replace(/[\s._/]+/g, "").replace(/-+/g, "-");

  for (const model of models) {
    if (ordered.length >= MAX_RELATED) break;
    const needle = normalizeToken(model);
    const queries = [model];
    const digits = model.match(/(\d{3,}\w*)/);
    if (digits?.[1] && digits[1] !== model) queries.push(digits[1]);

    const hits: { sku: string; name: string }[] = [];
    const seenHit = new Set<string>();
    for (const query of queries) {
      const { products } = searchProductsPaged(query, {
        page: 1,
        limit: 24,
        brands: brandHints.length ? brandHints : undefined,
      });
      for (const p of products) {
        if (seenHit.has(p.sku)) continue;
        if (!normalizeToken(`${p.sku} ${p.name}`).includes(needle)) continue;
        seenHit.add(p.sku);
        hits.push(p);
      }
    }
    for (const p of hits.slice(0, 3)) push(p.sku);
  }

  // Soft title search only when no URL/model hits — require brand + a model-ish token in name.
  if (ordered.length === 0 && item.title.trim().length >= 12) {
    const titleModels = extractModels(item.title);
    if (titleModels.length > 0) {
      for (const model of titleModels) {
        if (ordered.length >= MAX_RELATED) break;
        const { products } = searchProductsPaged(model, {
          page: 1,
          limit: 24,
          brands: brandHints.length ? brandHints : undefined,
        });
        const needle = normalizeToken(model);
        for (const p of products) {
          if (normalizeToken(`${p.sku} ${p.name}`).includes(needle)) push(p.sku);
        }
      }
    }
  }

  return ordered.slice(0, MAX_RELATED);
}

/** Rewrite manufacturer product URLs in body HTML to local /product/{sku}. */
export function rewriteBodyLinksToCatalog(html: string, relatedSkus: string[]): string {
  if (!html?.trim() || relatedSkus.length === 0) return html;
  const index = buildUrlIndex();
  const skuByUrl = new Map<string, string>();
  for (const sku of relatedSkus) {
    const product = getProductBySku(sku);
    if (!product?.externalUrl) continue;
    const key = normalizeMatchUrl(product.externalUrl);
    if (key) skuByUrl.set(key, sku);
    const tail = pathTail(product.externalUrl);
    if (tail) skuByUrl.set(`tail:${tail}`, sku);
  }

  const $ = cheerio.load(`<div id="r">${html}</div>`);
  $("#r a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (!href) return;
    const key = normalizeMatchUrl(href);
    let sku = (key && skuByUrl.get(key)) || null;
    if (!sku) {
      const matched = matchSkuFromHref(href, index);
      if (matched && relatedSkus.includes(matched)) sku = matched;
    }
    if (!sku) {
      const tail = pathTail(href);
      if (tail) sku = skuByUrl.get(`tail:${tail}`) || null;
    }
    if (sku) {
      $(el).attr("href", `/product/${encodeURIComponent(sku)}`);
    }
  });
  return ($("#r").html() || "").trim();
}

export function loadRelatedProductCards(skus: string[] | undefined | null): ProductSummary[] {
  if (!skus?.length) return [];
  const out: ProductSummary[] = [];
  const seen = new Set<string>();
  for (const sku of skus) {
    if (!sku || seen.has(sku)) continue;
    const card = getProductSummaryBySku(sku);
    if (!card) continue;
    seen.add(sku);
    out.push(card);
    if (out.length >= MAX_RELATED) break;
  }
  return out;
}
