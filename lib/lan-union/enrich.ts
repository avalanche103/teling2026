import * as cheerio from "cheerio";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import path from "path";
import type { ProductCharGroup, ProductDocument, ProductRaw } from "@/lib/types";
import { processMicroinformPackshot } from "@/lib/microinform/knockout-bg";
import { PUBLIC_IMAGES_DIR, URL_MAP_PATH, LAN_UNION_DIR } from "./paths";
import { normalizeLanUnionArticul } from "./build-product";
import { readLanUnionProducts, writeLanUnionProducts } from "./store";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const BASE = "https://lan-union.ru";
const MIN_IMAGE_BYTES = 8_000;

export type LanUnionUrlMap = Record<string, string>;

function ensureDir(): void {
  if (!existsSync(LAN_UNION_DIR)) mkdirSync(LAN_UNION_DIR, { recursive: true });
  if (!existsSync(PUBLIC_IMAGES_DIR)) mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
}

function articulKey(articul: string): string {
  return normalizeLanUnionArticul(articul).toUpperCase();
}

export function readUrlMap(): LanUnionUrlMap {
  ensureDir();
  if (!existsSync(URL_MAP_PATH)) return {};
  try {
    return JSON.parse(readFileSync(URL_MAP_PATH, "utf-8")) as LanUnionUrlMap;
  } catch {
    return {};
  }
}

export function writeUrlMap(map: LanUnionUrlMap): void {
  ensureDir();
  writeFileSync(URL_MAP_PATH, JSON.stringify(map, null, 2), "utf-8");
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(45000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function absolutize(url: string): string {
  try {
    return new URL(url, BASE).toString();
  } catch {
    return url;
  }
}

function extractArticulFromHtml(html: string): string | null {
  const skuJson = html.match(/"sku"\s*:\s*"([^"]+)"/i);
  if (skuJson?.[1]) return normalizeLanUnionArticul(skuJson[1]);
  const labeled = html.match(/Артикул[\s\S]{0,120}?<span[^>]*>\s*([^<]+)\s*<\/span>/i);
  if (labeled?.[1]) return normalizeLanUnionArticul(labeled[1]);
  const bare = html.match(/\b(ЛЮ-[А-ЯA-Z0-9.\-]+)/u);
  return bare?.[1] ? normalizeLanUnionArticul(bare[1]) : null;
}

function isJunkImage(url: string): boolean {
  const u = url.toLowerCase();
  if (!/\/images\/virtuemart\/product\//.test(u)) return true;
  if (/\/resized\//.test(u)) return true;
  if (/\.pdf(?:$|\?)/i.test(u)) return true;
  if (/sert_|box\.jpg|category\//i.test(u)) return true;
  return false;
}

function extractImageUrls(html: string): string[] {
  const urls: string[] = [];
  const re = /(?:src|data-src|data-lazy)=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const raw = m[1];
    if (!raw) continue;
    const abs = absolutize(raw);
    if (isJunkImage(abs)) continue;
    urls.push(abs.replace(/\.webp$/i, "").endsWith(".jpg") || abs.includes(".jpg")
      ? abs.replace(/\.jpg\.webp$/i, ".jpg")
      : abs);
  }
  // Prefer non-webp originals when both exist.
  const cleaned = urls.map((u) => u.replace(/\.jpg\.webp$/i, ".jpg"));
  return [...new Set(cleaned)].slice(0, 8);
}

function extractDescription($: cheerio.CheerioAPI): string {
  const blocks: string[] = [];
  // Prefer explicit description region.
  const candidates = [
    $(".product-description"),
    $(".vm-product-description"),
    $("#product-description"),
    $("div:contains('Описание')").filter((_, el) => {
      const t = $(el).children().first().text().trim();
      return /^описание$/i.test(t);
    }),
  ];
  for (const c of candidates) {
    if (c.length) {
      const html = c.html() || "";
      if (html.replace(/<[^>]+>/g, "").trim().length > 40) {
        return sanitizeHtml(html);
      }
    }
  }

  // Fallback: headings «Описание» → next siblings until next h2/h3.
  $("h2, h3, h4, strong, b").each((_, el) => {
    if (!/^описание$/i.test($(el).text().trim())) return;
    let node = $(el).parent();
    if (/^описание$/i.test(node.text().trim()) && node.children().length <= 2) {
      node = node.next();
    } else {
      node = $(el).next();
    }
    let guard = 0;
    while (node.length && guard < 12) {
      const tag = (node.prop("tagName") || "").toLowerCase();
      if (/^h[1-4]$/.test(tag)) break;
      const text = node.text().replace(/\s+/g, " ").trim();
      if (/^характеристики|^документы/i.test(text)) break;
      const html = node.html();
      if (html && text.length > 20) blocks.push(sanitizeHtml(html));
      node = node.next();
      guard += 1;
    }
  });
  if (blocks.length) return blocks.join("\n");

  // meta description as last resort
  const meta = $('meta[name="description"]').attr("content") || "";
  return meta.trim();
}

function sanitizeHtml(html: string): string {
  const $ = cheerio.load(`<div id="root">${html}</div>`);
  $("#root script, #root style, #root iframe, #root noscript").remove();
  $("#root a").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (!/^https?:\/\//i.test(href) && !href.startsWith("/")) {
      $(el).replaceWith($(el).text());
    }
  });
  return ($("#root").html() || "").trim();
}

function extractChars($: cheerio.CheerioAPI): ProductCharGroup[] {
  const items: Array<{ name: string; value: string }> = [];
  const push = (name: string, value: string) => {
    const n = name.replace(/\s+/g, " ").trim();
    const v = value.replace(/\s+/g, " ").trim();
    if (!n || !v || n.length > 100 || v.length > 300) return;
    if (/цена|наличие|артикул|тип товара/i.test(n)) return;
    // Boilerplate PoE on every LU patch cord / copper card — not a real differentiator.
    if (
      /^poe$/i.test(n) &&
      /соответствует стандарту|соотвествует стандарту/i.test(v)
    ) {
      return;
    }
    items.push({ name: n, value: v });
  };

  $("table tr").each((_, el) => {
    const cells = $(el).find("td, th");
    if (cells.length < 2) return;
    push($(cells[0]).text(), $(cells[1]).text());
  });

  // Definition lists / char rows used by some templates.
  $(".product-fields .product-field, .char-item, .characteristics tr").each((_, el) => {
    const name =
      $(el).find(".product-fields-title, .name, th, td").first().text() ||
      $(el).children().first().text();
    const value =
      $(el).find(".product-field-display, .value").first().text() ||
      $(el).children().last().text();
    if (name && value && name !== value) push(name, value);
  });

  if (!items.length) return [];
  const seen = new Set<string>();
  const unique = items.filter((it) => {
    const key = `${it.name}::${it.value}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [{ name: "Характеристики", items: unique.slice(0, 40) }];
}

function extractDocuments($: cheerio.CheerioAPI): ProductDocument[] {
  const docs: ProductDocument[] = [];
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (!/\.pdf(?:$|\?)/i.test(href)) return;
    const name = $(el).text().replace(/\s+/g, " ").trim() || path.basename(href);
    const abs = absolutize(href);
    if (/sert_|declar|даташит|datasheet|соответств/i.test(`${name} ${abs}`)) {
      docs.push({
        type: "pdf",
        name: name.slice(0, 120),
        url: abs,
      });
    }
  });
  const seen = new Set<string>();
  return docs.filter((d) => {
    if (seen.has(d.url)) return false;
    seen.add(d.url);
    return true;
  }).slice(0, 8);
}

async function downloadImage(url: string, destBasePath: string): Promise<string | null> {
  const baseNoExt = destBasePath.replace(/\.[^.]+$/i, "");
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "image/*" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < MIN_IMAGE_BYTES) return null;

    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    let outExt = "jpg";
    if (ctype.includes("webp") || /\.webp($|\?)/i.test(url)) outExt = "webp";
    else if (ctype.includes("png") || /\.png($|\?)/i.test(url)) outExt = "png";

    const finalPath = `${baseNoExt}.${outExt}`;
    writeFileSync(finalPath, buf);
    if (!existsSync(finalPath) || statSync(finalPath).size < MIN_IMAGE_BYTES) return null;
    return path.basename(finalPath);
  } catch {
    return null;
  }
}

async function listSitemapProductUrls(): Promise<string[]> {
  const indexXml = await fetchText(`${BASE}/sitemap.xml`);
  if (!indexXml) return [];
  const parts = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const urls: string[] = [];
  for (const part of parts) {
    if (!/sitemap_xml_\d+\.xml/i.test(part)) continue;
    const xml = await fetchText(part);
    if (!xml) continue;
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const loc = m[1];
      if (/\/catalog\/\d+-[a-z0-9-]+/i.test(loc) && !/optichesk|vols|om[234]|os2|mpo|mtp/i.test(loc)) {
        urls.push(loc);
      }
    }
  }
  return [...new Set(urls)];
}

export async function rebuildLanUnionUrlMap(params?: {
  limit?: number;
  progress?: (done: number, total: number) => void;
}): Promise<{ mapped: number; scanned: number }> {
  const urls = await listSitemapProductUrls();
  const limit = params?.limit && params.limit > 0 ? Math.min(params.limit, urls.length) : urls.length;
  const map = readUrlMap();
  let scanned = 0;
  for (let i = 0; i < limit; i++) {
    const url = urls[i];
    scanned += 1;
    params?.progress?.(scanned, limit);
    const html = await fetchText(url);
    if (!html) continue;
    const articul = extractArticulFromHtml(html);
    if (!articul) continue;
    map[articulKey(articul)] = url;
    // Gentle pacing
    if (i % 20 === 19) await new Promise((r) => setTimeout(r, 200));
  }
  writeUrlMap(map);
  return { mapped: Object.keys(map).length, scanned };
}

export interface ScrapedLanUnionPage {
  url: string;
  articul: string | null;
  description: string;
  chars: ProductCharGroup[];
  documents: ProductDocument[];
  imageUrls: string[];
}

export async function scrapeLanUnionProductPage(url: string): Promise<ScrapedLanUnionPage | null> {
  const html = await fetchText(url);
  if (!html) return null;
  const $ = cheerio.load(html);
  return {
    url,
    articul: extractArticulFromHtml(html),
    description: extractDescription($),
    chars: extractChars($),
    documents: extractDocuments($),
    imageUrls: extractImageUrls(html),
  };
}

async function saveLocalPictures(
  sku: string,
  imageUrls: string[],
): Promise<string[]> {
  ensureDir();
  const skuSafe = sku.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
  const written: string[] = [];
  for (let i = 0; i < Math.min(imageUrls.length, 6); i++) {
    // Same naming as Microinform/Concept: sku_1.jpg → knockout → sku_1.webp
    const destBase = path.join(PUBLIC_IMAGES_DIR, `${skuSafe}_${i + 1}.jpg`);
    const name = await downloadImage(imageUrls[i], destBase);
    if (!name) continue;
    const abs = path.join(PUBLIC_IMAGES_DIR, name);
    let publicName = name;
    try {
      const webpPath = await processMicroinformPackshot(abs);
      publicName = path.basename(webpPath);
    } catch {
      /* keep opaque download if knockout fails */
    }
    // Drop legacy _luN leftovers for this slot if any.
    for (const legacy of readdirSync(PUBLIC_IMAGES_DIR)) {
      if (
        legacy.startsWith(`${skuSafe}_lu${i + 1}.`) ||
        (legacy.startsWith(`${skuSafe}_${i + 1}.`) &&
          legacy !== publicName &&
          !legacy.endsWith(".webp"))
      ) {
        try {
          unlinkSync(path.join(PUBLIC_IMAGES_DIR, legacy));
        } catch {
          /* ignore */
        }
      }
    }
    written.push(`/images/${publicName}`);
  }
  return written;
}

export interface EnrichResult {
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  imagesDownloaded: number;
  urlMapBuilt: boolean;
  errors: string[];
}

export async function enrichLanUnionProducts(params?: {
  onlyMissing?: boolean;
  limit?: number;
  productIds?: number[];
  rebuildUrlMap?: boolean;
}): Promise<EnrichResult> {
  const onlyMissing = params?.onlyMissing !== false;
  const limit = typeof params?.limit === "number" ? Math.max(1, params.limit) : 30;
  const idFilter = Array.isArray(params?.productIds)
    ? new Set(params.productIds.filter(Number.isFinite))
    : null;

  let map = readUrlMap();
  let urlMapBuilt = false;
  // Full sitemap crawl is slow — only when explicitly requested from admin.
  if (params?.rebuildUrlMap === true) {
    await rebuildLanUnionUrlMap({ limit: 800 });
    map = readUrlMap();
    urlMapBuilt = true;
  }

  const products = readLanUnionProducts();
  const targets = products.filter((p) => {
    if (idFilter && !idFilter.has(p.id)) return false;
    if (p.metadata?.absent_from_price) return false;
    if (!onlyMissing) return true;
    const hasDesc = Boolean(p.metadata?.description?.trim());
    const hasPics = (p.metadata?.pictures?.length || 0) > 0;
    return !hasDesc || !hasPics;
  }).slice(0, limit);

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;
  let imagesDownloaded = 0;
  const errors: string[] = [];
  const next = [...products];
  const byId = new Map(next.map((p, idx) => [p.id, idx]));

  for (const product of targets) {
    processed += 1;
    const articul = product.metadata?.articul || "";
    const key = articulKey(articul);
    let url = map[key] || product.metadata?.url || "";

    if (!url || !/lan-union\.ru/i.test(url)) {
      // Opportunistic: try slug search via sitemap rebuild for this articulus only if map tiny.
      skipped += 1;
      errors.push(`${articul || product.sku}: нет URL на lan-union.ru`);
      continue;
    }

    try {
      const scraped = await scrapeLanUnionProductPage(url);
      if (!scraped) {
        failed += 1;
        errors.push(`${articul}: не удалось загрузить ${url}`);
        continue;
      }

      const idx = byId.get(product.id);
      if (idx == null) continue;
      const current = next[idx];
      const prevDesc = current.metadata?.description || "";
      const prevPics = (current.metadata?.pictures || []).filter(
        (p) => typeof p === "string" && p.trim(),
      );
      const localPrev = prevPics.filter((p) => p.startsWith("/images/"));

      let pictures = localPrev.length ? localPrev : prevPics;
      if ((!onlyMissing || pictures.length === 0) && scraped.imageUrls.length) {
        const downloaded = await saveLocalPictures(current.sku, scraped.imageUrls.slice(0, 3));
        if (downloaded.length) {
          pictures = downloaded;
          imagesDownloaded += downloaded.length;
        } else if (!pictures.length) {
          // Fall back to remote manufacturer URLs (next.config allows supplier hosts).
          pictures = scraped.imageUrls.slice(0, 4);
        }
      }

      const description =
        prevDesc.trim().length > 40
          ? prevDesc
          : scraped.description || prevDesc;

      const chars =
        (current.metadata?.chars?.length || 0) > 0
          ? current.metadata.chars
          : scraped.chars;

      const documents =
        (current.metadata?.documents?.length || 0) > 0
          ? current.metadata.documents
          : scraped.documents;

      next[idx] = {
        ...current,
        metadata: {
          ...current.metadata,
          url,
          description,
          chars,
          documents,
          pictures,
        },
      };

      if (scraped.articul) {
        map[articulKey(scraped.articul)] = url;
      }
      succeeded += 1;
    } catch (e) {
      failed += 1;
      errors.push(
        `${articul}: ${e instanceof Error ? e.message : "ошибка обогащения"}`,
      );
    }
  }

  writeLanUnionProducts(next);
  writeUrlMap(map);

  return {
    processed,
    succeeded,
    failed,
    skipped,
    imagesDownloaded,
    urlMapBuilt,
    errors: errors.slice(0, 20),
  };
}

/** Resolve URL for a single articul, updating the map when found via rebuild. */
export async function ensureUrlForArticul(articul: string): Promise<string | null> {
  const key = articulKey(articul);
  const map = readUrlMap();
  if (map[key]) return map[key];
  return null;
}
