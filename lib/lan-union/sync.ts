import type { ProductRaw, SectionRaw } from "@/lib/types";
import { buildLanUnionProduct, normalizeLanUnionArticul } from "./build-product";
import type { ParsedLanUnionPriceBook } from "./parse-price";
import { readCachedLanUnionPriceBook } from "./price-cache";
import {
  buildDefaultSectionMap,
  defaultActionForTitle,
  overrideSectionIdForProduct,
} from "./section-hints";
import {
  readLanUnionProducts,
  readOccupiedSkus,
  readSectionMap,
  readSettings,
  readState,
  readSections,
  shouldSkipStatus,
  writeLanUnionProducts,
  writeSectionMap,
  writeSections,
  writeSettings,
  writeState,
  type LanUnionSettings,
  type LanUnionState,
  type SectionMap,
  type SectionMapAction,
} from "./store";

function resolveOrCreateSection(
  action: SectionMapAction,
  sections: SectionRaw[],
): { section: SectionRaw | null; created: boolean; sections: SectionRaw[] } {
  if (action.action === "skip") return { section: null, created: false, sections };
  if (action.action === "existing") {
    const section = sections.find((s) => s.id === action.sectionId) || null;
    return { section, created: false, sections };
  }

  const existingBySlug = sections.find((s) => s.external_id === action.externalId);
  if (existingBySlug) return { section: existingBySlug, created: false, sections };

  const maxId = sections.reduce((m, s) => Math.max(m, s.id), 0);
  const newId = maxId + 1;
  const parent = sections.find((s) => s.id === action.parentId);
  if (!parent) {
    throw new Error(
      `Refusing to create Lan Union section "${action.name}": parent ${action.parentId} not found`,
    );
  }
  const level = (parent.metadata?.level ?? 1) + 1;
  const created: SectionRaw = {
    id: newId,
    name: action.name,
    parent: action.parentId,
    external_id: action.externalId,
    metadata: {
      id: newId,
      name: action.name,
      sort: 500,
      code: action.externalId,
      url: "",
      level,
      parent_id: action.parentId,
      picture: "",
      selected_filters: action.selectedFilters || ["brand", "price"],
      source: "lan-union",
    },
  };
  return { section: created, created: true, sections: [...sections, created] };
}

function productKey(articul: string): string {
  return normalizeLanUnionArticul(articul).toUpperCase();
}

export interface AnalyzeResult {
  settings: LanUnionSettings;
  sectionMap: SectionMap;
  sections: Array<{
    title: string;
    productCount: number;
    mapping: SectionMapAction;
  }>;
  counts: {
    copperProducts: number;
    selectedProducts: number;
    skippedOptical: number;
    skippedDiscontinued: number;
    willCreateSections: number;
    willSkipSections: number;
  };
  meta: {
    fetchedAt?: string;
    sourceName?: string;
    sheetName?: string;
    totalSheetProducts?: number;
  };
}

export function analyzeLanUnionCatalog(
  book: ParsedLanUnionPriceBook | null,
  sectionMapOverride?: SectionMap,
): AnalyzeResult {
  const settings = readSettings();
  const copperSections = book?.sections || [];
  const defaults = buildDefaultSectionMap(copperSections);
  const savedMap = readSectionMap();
  const sectionMap: SectionMap = {
    ...defaults,
    ...savedMap,
    ...(sectionMapOverride || {}),
  };

  for (const section of copperSections) {
    if (!sectionMap[section.title]) {
      sectionMap[section.title] = defaultActionForTitle(section.title);
    }
  }

  const mappedTitles = new Set(
    Object.entries(sectionMap)
      .filter(([, action]) => action.action !== "skip")
      .map(([title]) => title),
  );

  const selected = (book?.products || []).filter(
    (p) => mappedTitles.has(p.sectionTitle) && !shouldSkipStatus(p.status, settings),
  );

  const willCreateSections = new Set(
    Object.values(sectionMap)
      .filter((a) => a.action === "create")
      .map((a) => (a.action === "create" ? a.externalId : "")),
  ).size;

  return {
    settings,
    sectionMap,
    sections: copperSections.map((s) => ({
      title: s.title,
      productCount: s.productCount,
      mapping: sectionMap[s.title] || { action: "skip" },
    })),
    counts: {
      copperProducts: book?.products.length || 0,
      selectedProducts: selected.length,
      skippedOptical: book?.skippedOptical || 0,
      skippedDiscontinued: book?.skippedDiscontinued || 0,
      willCreateSections,
      willSkipSections: copperSections.filter(
        (s) => (sectionMap[s.title] || { action: "skip" }).action === "skip",
      ).length,
    },
    meta: {
      fetchedAt: book?.fetchedAt,
      sourceName: book?.sourceName,
      sheetName: book?.sheetName,
      totalSheetProducts: book?.totalSheetProducts,
    },
  };
}

export function analyzeFromCaches(sectionMapOverride?: SectionMap): AnalyzeResult {
  return analyzeLanUnionCatalog(readCachedLanUnionPriceBook(), sectionMapOverride);
}

export interface ApplyResult {
  upserted: number;
  created: number;
  updated: number;
  hiddenAbsent: number;
  pendingNew: number;
  createdSections: string[];
  totalLanUnion: number;
  applied: number;
}

export function applyLanUnionCatalog(params: {
  book: ParsedLanUnionPriceBook | null;
  sectionMapInput: SectionMap;
  settingsPatch?: Partial<LanUnionSettings>;
}): ApplyResult {
  const current = readSettings();
  const settings: LanUnionSettings = {
    ...current,
    ...(params.settingsPatch || {}),
    statusDeliveryMap: {
      ...current.statusDeliveryMap,
      ...(params.settingsPatch?.statusDeliveryMap || {}),
    },
    skipStatuses:
      params.settingsPatch?.skipStatuses || current.skipStatuses,
  };
  writeSettings(settings);
  writeSectionMap(params.sectionMapInput);

  const book = params.book;
  if (!book || book.products.length === 0) {
    throw new Error("Нет данных: загрузите прайс Lan Union (.xls).");
  }

  let sections = readSections();
  const createdSections: string[] = [];
  const titleToSection = new Map<string, SectionRaw>();

  for (const [title, action] of Object.entries(params.sectionMapInput)) {
    const resolved = resolveOrCreateSection(action, sections);
    sections = resolved.sections;
    if (resolved.created && resolved.section) createdSections.push(resolved.section.name);
    if (resolved.section) titleToSection.set(title, resolved.section);
  }
  writeSections(sections);

  const state: LanUnionState = readState();
  const occupied = readOccupiedSkus();
  for (const sku of Object.values(state.articulToSku)) occupied.add(sku);

  const previous = readLanUnionProducts();
  const previousByKey = new Map<string, ProductRaw>();
  for (const p of previous) {
    const articul = p.metadata?.articul || "";
    if (!articul) continue;
    previousByKey.set(productKey(articul), p);
  }

  const nextProducts: ProductRaw[] = [];
  const keepKeys = new Set<string>();
  let created = 0;
  let updated = 0;
  let applied = 0;

  for (const row of book.products) {
    if (shouldSkipStatus(row.status, settings)) continue;
    const mapped = titleToSection.get(row.sectionTitle);
    if (!mapped) continue;

    const overriddenId = overrideSectionIdForProduct(mapped.id, row.name);
    const section =
      overriddenId === mapped.id
        ? mapped
        : sections.find((s) => s.id === overriddenId) || mapped;

    const key = productKey(row.articul);
    const prev = previousByKey.get(key) || null;
    const product = buildLanUnionProduct({
      articul: row.articul,
      name: row.name,
      rub: row.rub,
      unit: row.unit,
      status: row.status,
      section,
      sectionTitle: row.sectionTitle,
      settings,
      state,
      occupiedSkus: occupied,
      previous: prev,
      onRequest: row.onRequest,
    });
    nextProducts.push(product);
    keepKeys.add(key);
    applied += 1;
    if (prev) updated += 1;
    else created += 1;
  }

  const absentStamp = (() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  })();

  let hiddenAbsent = 0;
  for (const prev of previous) {
    const articul = prev.metadata?.articul || "";
    const key = productKey(articul);
    if (!key || keepKeys.has(key)) continue;
    hiddenAbsent += 1;
    const { import_status: _drop, ...restMeta } = prev.metadata || {};
    nextProducts.push({
      ...prev,
      visible: false,
      metadata: {
        ...restMeta,
        absent_from_price: true,
        updated: absentStamp,
      },
    });
  }

  const pendingNew = nextProducts.filter((p) => p.metadata?.import_status === "new").length;
  writeLanUnionProducts(nextProducts);
  writeState(state);

  return {
    upserted: created + updated,
    created,
    updated,
    hiddenAbsent,
    pendingNew,
    createdSections,
    totalLanUnion: nextProducts.length,
    applied,
  };
}
