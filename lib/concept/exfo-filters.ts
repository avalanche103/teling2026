/**
 * EXFO rows we do not publish:
 * - series / family landing pages ("Серия MaxTester 600", "FTB Lite 700 series", …)
 * - generic category hubs ("Лабораторное оборудование")
 *
 * Note: JS `\b` is ASCII-only and breaks on Cyrillic ("серия") — use explicit edges.
 */

function hasCyrillicSeriesWord(blob: string): boolean {
  // "серия" / "cерия" (Latin c + Cyrillic) / "Серии"
  return /(?:^|[^\p{L}\p{N}])[cс]ери[яи](?=$|[^\p{L}\p{N}])/iu.test(blob);
}

export function isExcludedExfoProduct(
  articul: string,
  name = "",
  url = "",
): boolean {
  const art = String(articul || "").replace(/\s+/g, " ").trim();
  const title = String(name || "").replace(/\s+/g, " ").trim();
  const href = String(url || "").trim();
  const blob = `${art} ${title} ${href}`;
  if (!blob.trim()) return false;

  if (hasCyrillicSeriesWord(blob)) return true;
  if (/\bseries\b|\bseriya\b/i.test(blob)) return true;
  if (/-(?:series|seriya)(?:\/|$)|\/(?:exfo-)?seriya[-/]/i.test(href)) return true;

  // Category hub pages without a concrete sellable model.
  if (/лабораторное\s+оборудование\s*$/i.test(title)) return true;
  if (/^EXFO-?ЛАБОРАТОРНОЕ-?ОБОРУДОВАНИЕ$/i.test(art.replace(/\s+/g, "-"))) return true;

  return false;
}

/** True when a shorter family key is already covered by published variant SKUs. */
export function isExfoFamilyCoveredByVariants(
  articul: string,
  existingArticuls: Iterable<string>,
): boolean {
  const key = String(articul || "")
    .replace(/\s+/g, "")
    .replace(/[–—]/g, "-")
    .toUpperCase();
  if (!key || key.length < 4) return false;
  const prefix = `${key}-`;
  for (const raw of existingArticuls) {
    const other = String(raw || "")
      .replace(/\s+/g, "")
      .replace(/[–—]/g, "-")
      .toUpperCase();
    if (other.startsWith(prefix)) return true;
  }
  return false;
}
