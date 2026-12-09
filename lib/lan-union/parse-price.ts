import * as XLSX from "xlsx";
import { parseRubNumber } from "./pricing";
import { isCopperScsSectionTitle, isOpticalSectionTitle } from "./section-hints";

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("codepage");
} catch {
  /* optional */
}

export const LAN_UNION_SCS_SHEET = "Лан Юнион СКС";

export interface ParsedLanUnionRow {
  articul: string;
  name: string;
  rub: number | null;
  unit: string;
  status: string;
  sectionTitle: string;
  stock: string;
  transit: string;
  priceGroup: string;
  row: number;
  onRequest: boolean;
}

export interface ParsedLanUnionSection {
  title: string;
  productCount: number;
}

export interface ParsedLanUnionPriceBook {
  fetchedAt: string;
  sourceName: string;
  sheetName: string;
  products: ParsedLanUnionRow[];
  sections: ParsedLanUnionSection[];
  skippedOptical: number;
  skippedDiscontinued: number;
  totalSheetProducts: number;
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return String(value).replace(/\r\n/g, "\n").trim();
}

function isCategoryRow(articul: string, name: string): boolean {
  return !articul && Boolean(name) && name.length > 1;
}

function isHeaderRow(articul: string, name: string): boolean {
  const a = articul.toLowerCase();
  const n = name.toLowerCase();
  return (
    a.includes("артикул") ||
    n === "номенклатура" ||
    n.includes("номенклатура.артикул")
  );
}

function pickSheetName(names: string[]): string | null {
  const exact = names.find((n) => n.trim() === LAN_UNION_SCS_SHEET);
  if (exact) return exact;
  const fuzzy = names.find((n) => /скс/i.test(n) && /лан|юнион|lan/i.test(n));
  return fuzzy || null;
}

/**
 * Parse Lan Union dealer workbook. Only copper SCS from sheet «Лан Юнион СКС».
 * Optical `2.*` / optical pockets in `4.*` are skipped.
 */
export function parseLanUnionPriceBuffer(
  buffer: Buffer,
  sourceName = "lan_union_price.xls",
): ParsedLanUnionPriceBook {
  const wb = XLSX.read(buffer, {
    type: "buffer",
    cellDates: false,
    codepage: 1251,
  });
  const sheetName = pickSheetName(wb.SheetNames);
  if (!sheetName) {
    return {
      fetchedAt: new Date().toISOString(),
      sourceName,
      sheetName: "",
      products: [],
      sections: [],
      skippedOptical: 0,
      skippedDiscontinued: 0,
      totalSheetProducts: 0,
    };
  }

  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
    header: 1,
    defval: "",
    raw: true,
  }) as unknown[][];

  let currentSection = "Лан Юнион СКС";
  const products: ParsedLanUnionRow[] = [];
  const sectionCounts = new Map<string, number>();
  let skippedOptical = 0;
  let skippedDiscontinued = 0;
  let totalSheetProducts = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    const articul = cellText(row[1]).replace(/\s+/g, " ").trim();
    const name = cellText(row[2]).replace(/\s+/g, " ").trim();

    if (isHeaderRow(articul, name)) continue;

    if (isCategoryRow(articul, name)) {
      currentSection = name;
      if (!sectionCounts.has(currentSection)) sectionCounts.set(currentSection, 0);
      continue;
    }

    if (!articul || !name) continue;
    totalSheetProducts += 1;

    if (!isCopperScsSectionTitle(currentSection) || isOpticalSectionTitle(currentSection)) {
      skippedOptical += 1;
      continue;
    }
    // Extra safety: optical markers in the product name while under ambiguous section.
    if (/\bВО\b|волоконно|оптическ/i.test(name) && !/медн/i.test(name)) {
      skippedOptical += 1;
      continue;
    }

    const status = cellText(row[9]);
    if (/снято\s+с\s+производств/i.test(status)) {
      skippedDiscontinued += 1;
      // Still skip at parse time; settings may also skip on apply.
      continue;
    }

    const rub = parseRubNumber(row[8]) ?? parseRubNumber(row[6]);
    const onRequest = rub == null;

    products.push({
      articul,
      name,
      rub,
      unit: cellText(row[7]) || "шт",
      status,
      sectionTitle: currentSection,
      stock: cellText(row[3]),
      transit: cellText(row[4]),
      priceGroup: cellText(row[5]),
      row: i + 1,
      onRequest,
    });
    sectionCounts.set(currentSection, (sectionCounts.get(currentSection) || 0) + 1);
  }

  const sections: ParsedLanUnionSection[] = [...sectionCounts.entries()]
    .filter(([, count]) => count > 0)
    .map(([title, productCount]) => ({ title, productCount }));

  return {
    fetchedAt: new Date().toISOString(),
    sourceName,
    sheetName,
    products,
    sections,
    skippedOptical,
    skippedDiscontinued,
    totalSheetProducts,
  };
}
