export interface ProductModificationRow {
  model: string;
  description: string;
  /** Optional pre-split lines for port/config text. */
  lines: string[];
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
 * Skips header row when it looks like Модель / Описание.
 */
export function parseModificationsTable(tableHtml: string): ProductModificationRow[] {
  const html = String(tableHtml || "").trim();
  if (!html) return [];

  const rows: ProductModificationRow[] = [];
  const trRe = /<tr[\s\S]*?<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRe.exec(html))) {
    const cells = [...trMatch[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) =>
      cellText(m[1] || ""),
    );
    if (cells.length < 2) continue;
    const model = cells[0]!;
    const description = cells.slice(1).join(" ").trim();
    if (!model || !description) continue;
    if (/^модель$/i.test(model) && /^описание$/i.test(description)) continue;
    rows.push({
      model,
      description,
      lines: splitModificationDescription(description),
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
