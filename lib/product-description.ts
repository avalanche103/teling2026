export interface ProductModificationRow {
  model: string;
  description: string;
  /** Optional pre-split lines for port/config text. */
  lines: string[];
  /** Linked catalog SKU (priced sibling). */
  sku?: string;
  /** Numeric price when known (BYN). */
  price?: number | null;
  /** Preformatted price label (e.g. «23532,00 Br» or «По запросу»). */
  priceLabel?: string;
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : _;
    });
}

function cellText(raw: string): string {
  return decodeBasicEntities(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSkuFromCell(raw: string): string | undefined {
  const href = String(raw || "").match(
    /href=["']\/product\/([^"'?#]+)["']/i,
  );
  if (href?.[1]) return decodeURIComponent(href[1]);
  const data = String(raw || "").match(/data-sku=["']([^"']+)["']/i);
  if (data?.[1]) return data[1].trim();
  return undefined;
}

function parsePriceCell(raw: string): { price?: number | null; priceLabel?: string } {
  const text = cellText(raw);
  if (!text) return {};
  if (/по\s*запросу/i.test(text)) return { price: null, priceLabel: "По запросу" };
  const num = Number(
    text
      .replace(/\s+/g, "")
      .replace(/[^\d,.-]/g, "")
      .replace(",", "."),
  );
  if (Number.isFinite(num) && num > 0) {
    return { price: num, priceLabel: text };
  }
  return { priceLabel: text };
}

/** Split «Порт 1: … Порт 2: …» into readable lines. */
export function splitModificationDescription(text: string): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean
    .split(/(?=\bПорт\s*\d+\s*:)/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [clean];
}

/**
 * Parse a raw supplier «Доступные модификации» table into rows.
 * Supports 2-col (model/desc) and 3-col (model/desc/price) layouts.
 * Skips header row when it looks like Модель / Описание [/ Цена].
 */
export function parseModificationsTable(tableHtml: string): ProductModificationRow[] {
  const html = String(tableHtml || "").trim();
  if (!html) return [];

  const rows: ProductModificationRow[] = [];
  const trRe = /<tr[\s\S]*?<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRe.exec(html))) {
    const rawCells = [...trMatch[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(
      (m) => m[1] || "",
    );
    if (rawCells.length < 2) continue;

    const model = cellText(rawCells[0] || "");
    const sku = extractSkuFromCell(rawCells[0] || "");
    let description = "";
    let priceInfo: { price?: number | null; priceLabel?: string } = {};

    if (rawCells.length >= 3) {
      description = cellText(rawCells[1] || "");
      priceInfo = parsePriceCell(rawCells[2] || "");
      // Header: Модель | … | Цена
      if (/^модель$/i.test(model) && /^цена$/i.test(cellText(rawCells[2] || ""))) {
        continue;
      }
    } else {
      description = cellText(rawCells[1] || "");
      if (/^модель$/i.test(model) && /^описание|комплектация/i.test(description)) {
        continue;
      }
    }

    if (!model || !description) continue;
    rows.push({
      model,
      description,
      lines: splitModificationDescription(description),
      ...(sku ? { sku } : {}),
      ...priceInfo,
    });
  }
  return rows;
}

/**
 * Split supplier HTML into prose description and optional «Доступные модификации» table.
 */
export function splitProductDescription(html: string): {
  bodyHtml: string;
  modificationsHtml: string | null;
  modifications: ProductModificationRow[];
} {
  const raw = String(html || "").trim();
  if (!raw) return { bodyHtml: "", modificationsHtml: null, modifications: [] };

  const re =
    /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(<table[\s\S]*?<\/table>)/i;
  const match = raw.match(re);
  if (match && typeof match.index === "number") {
    const modificationsHtml = match[1]!.trim();
    const bodyHtml = `${raw.slice(0, match.index)}${raw.slice(match.index + match[0].length)}`
      .replace(/(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+/gi, "")
      .replace(/(?:<p>\s*<\/p>\s*)+$/g, "")
      .trim();
    return {
      bodyHtml,
      modificationsHtml,
      modifications: parseModificationsTable(modificationsHtml),
    };
  }

  return { bodyHtml: raw, modificationsHtml: null, modifications: [] };
}

/** Strip existing modifications block so a fresh table can be appended. */
export function stripModificationsBlock(html: string): string {
  return String(html || "")
    .replace(
      /(?:<p>\s*(?:<strong>\s*)?Доступные модификации(?:\s*<\/strong>)?\s*<\/p>\s*)+(?:<table[\s\S]*?<\/table>)/gi,
      "",
    )
    .replace(/(?:<p>\s*<\/p>\s*)+$/g, "")
    .trim();
}
