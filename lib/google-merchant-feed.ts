import {
  getLocalImageUrls,
  getVisibleProductsRaw,
} from "@/lib/data";
import { hasPrice, normalizeCurrency, stripHtml } from "@/lib/format";
import type { ProductRaw } from "@/lib/types";

const TITLE_MAX = 150;
const DESCRIPTION_MAX = 5000;
const MAX_ADDITIONAL_IMAGES = 9;

function getSiteOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "https://teling.by";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://teling.by";
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncatePlain(text: string, max: number): string {
  if (text.length <= max) return text;
  const sliced = text.slice(0, max - 1);
  const breakAt = Math.max(
    sliced.lastIndexOf(" "),
    sliced.lastIndexOf("."),
    sliced.lastIndexOf(","),
  );
  const base = breakAt > max * 0.6 ? sliced.slice(0, breakAt) : sliced;
  return `${base.trimEnd()}…`;
}

function productTitle(p: ProductRaw): string {
  const raw =
    (typeof p.custom_name === "string" && p.custom_name.trim()) ||
    (typeof p.name === "string" && p.name.trim()) ||
    (typeof p.original_name === "string" && p.original_name.trim()) ||
    "Товар";
  return truncatePlain(raw.replace(/\s+/g, " ").trim(), TITLE_MAX);
}

function productDescription(p: ProductRaw, title: string, sku: string): string {
  const plain = stripHtml(p.metadata?.description || "").replace(/\s+/g, " ").trim();
  if (plain.length >= 30) return truncatePlain(plain, DESCRIPTION_MAX);
  return truncatePlain(`${title}. Артикул ${sku}. Купить в каталоге Teling.by.`, DESCRIPTION_MAX);
}

function productBrand(p: ProductRaw): string {
  const brand = (p.metadata?.brand || p.vendor || "").trim();
  if (!brand || /^unknown$/i.test(brand) || /^noname$/i.test(brand)) return "";
  return brand;
}

function toAbsoluteUrl(raw: string, origin: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("/")) return `${origin}${value}`;
  return null;
}

function productImageUrls(p: ProductRaw, origin: string): string[] {
  const sku = typeof p.sku === "string" ? p.sku.trim() : "";
  const seen = new Set<string>();
  const out: string[] = [];

  const candidates = [
    ...(sku ? getLocalImageUrls(sku) : []),
    ...((p.metadata?.pictures || []).filter(
      (url): url is string => typeof url === "string" && url.trim().length > 0,
    )),
  ];

  for (const raw of candidates) {
    const abs = toAbsoluteUrl(raw, origin);
    if (!abs || seen.has(abs)) continue;
    seen.add(abs);
    out.push(abs);
    if (out.length >= 1 + MAX_ADDITIONAL_IMAGES) break;
  }

  return out;
}

function cdata(value: string): string {
  // Keep descriptions in CDATA; escape residual ]]> just in case.
  return `<![CDATA[${value.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

function buildItemXml(
  p: ProductRaw,
  origin: string,
): string | null {
  const sku = typeof p.sku === "string" ? p.sku.trim() : "";
  if (!sku || !hasPrice(p.price)) return null;

  const images = productImageUrls(p, origin);
  if (images.length === 0) return null;

  const title = productTitle(p);
  const description = productDescription(p, title, sku);
  const brand = productBrand(p);
  const currency = normalizeCurrency(p.currency_code || p.currency || "BYN");
  const link = `${origin}/product/${encodeURIComponent(sku)}`;
  const [imageLink, ...additional] = images;

  const lines = [
    "<item>",
    `<g:id>${escapeXml(sku)}</g:id>`,
    `<title>${cdata(title)}</title>`,
    `<link>${escapeXml(link)}</link>`,
    `<description>${cdata(description)}</description>`,
    `<g:image_link>${escapeXml(imageLink!)}</g:image_link>`,
  ];

  for (const img of additional) {
    lines.push(`<g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`);
  }

  lines.push(
    `<g:price>${p.price.toFixed(2)} ${escapeXml(currency)}</g:price>`,
    "<g:availability>in_stock</g:availability>",
    "<g:condition>new</g:condition>",
    `<g:mpn>${escapeXml(sku)}</g:mpn>`,
  );

  if (brand) {
    lines.push(`<g:brand>${escapeXml(brand)}</g:brand>`);
  } else {
    lines.push("<g:identifier_exists>no</g:identifier_exists>");
  }

  lines.push(
    "<g:shipping>",
    "<g:country>BY</g:country>",
    "<g:service>Pickup</g:service>",
    `<g:price>0.00 ${escapeXml(currency)}</g:price>`,
    "</g:shipping>",
    "</item>",
  );

  return lines.join("");
}

/** Build Google Merchant RSS 2.0 XML (full catalog snapshot). */
export function buildGoogleMerchantFeedXml(): string {
  const origin = getSiteOrigin();
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>${escapeXml("Teling.by")}</title>`,
    `<link>${escapeXml(origin)}</link>`,
    `<description>${escapeXml("Каталог оборудования Teling.by")}</description>`,
  ];

  for (const product of getVisibleProductsRaw()) {
    const item = buildItemXml(product, origin);
    if (item) parts.push(item);
  }

  parts.push(`</channel>`, `</rss>`);
  return parts.join("\n");
}
