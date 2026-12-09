import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import type { ProductRaw, SectionRaw } from "@/lib/types";
import {
  CONCEPT_PRODUCTS_PATH,
  LAN_UNION_DIR,
  MICROINFORM_PRODUCTS_PATH,
  PRODUCTS_PATH,
  SECTION_MAP_PATH,
  SECTIONS_PATH,
  SETTINGS_PATH,
  SSD_PRODUCTS_PATH,
  STATE_PATH,
} from "./paths";
import { LAN_UNION_ID_MIN } from "./sku";

export type LanUnionStatus =
  | "Складская позиция"
  | "Быстрая поставка"
  | "Под заказ"
  | "Снято с производства"
  | string;

export interface LanUnionSettings {
  rubToBynRate: number;
  markupPercent: number;
  statusDeliveryMap: Record<string, string>;
  /** Statuses that must not be imported. */
  skipStatuses: string[];
}

export interface LanUnionState {
  nextId: number;
  nextSkuSeq: number;
  articulToSku: Record<string, string>;
  articulToId: Record<string, number>;
}

export type SectionMapAction =
  | { action: "skip" }
  | { action: "existing"; sectionId: number }
  | {
      action: "create";
      name: string;
      externalId: string;
      parentId: number;
      selectedFilters?: string[];
    };

export type SectionMap = Record<string, SectionMapAction>;

export const DEFAULT_STATUS_DELIVERY_MAP: Record<string, string> = {
  "Складская позиция": "1-2 дня",
  "Быстрая поставка": "1-3 дня",
  "Под заказ": "По запросу",
};

const DEFAULT_SETTINGS: LanUnionSettings = {
  rubToBynRate: 0.035,
  markupPercent: 15,
  statusDeliveryMap: { ...DEFAULT_STATUS_DELIVERY_MAP },
  skipStatuses: ["Снято с производства"],
};

const DEFAULT_STATE: LanUnionState = {
  nextId: LAN_UNION_ID_MIN,
  nextSkuSeq: 1,
  articulToSku: {},
  articulToId: {},
};

function ensureDir(): void {
  if (!existsSync(LAN_UNION_DIR)) {
    mkdirSync(LAN_UNION_DIR, { recursive: true });
  }
}

export function readSettings(): LanUnionSettings {
  ensureDir();
  if (!existsSync(SETTINGS_PATH)) {
    writeSettings(DEFAULT_SETTINGS);
    return structuredClone(DEFAULT_SETTINGS);
  }
  const raw = JSON.parse(readFileSync(SETTINGS_PATH, "utf-8")) as Partial<LanUnionSettings>;
  return {
    rubToBynRate:
      typeof raw.rubToBynRate === "number" && Number.isFinite(raw.rubToBynRate) && raw.rubToBynRate > 0
        ? raw.rubToBynRate
        : DEFAULT_SETTINGS.rubToBynRate,
    markupPercent:
      typeof raw.markupPercent === "number" && Number.isFinite(raw.markupPercent)
        ? raw.markupPercent
        : DEFAULT_SETTINGS.markupPercent,
    statusDeliveryMap:
      raw.statusDeliveryMap && typeof raw.statusDeliveryMap === "object"
        ? { ...DEFAULT_STATUS_DELIVERY_MAP, ...raw.statusDeliveryMap }
        : { ...DEFAULT_STATUS_DELIVERY_MAP },
    skipStatuses: Array.isArray(raw.skipStatuses)
      ? raw.skipStatuses.filter((v): v is string => typeof v === "string")
      : [...DEFAULT_SETTINGS.skipStatuses],
  };
}

export function writeSettings(settings: LanUnionSettings): void {
  ensureDir();
  writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), "utf-8");
}

export function readState(): LanUnionState {
  ensureDir();
  if (!existsSync(STATE_PATH)) {
    writeState(DEFAULT_STATE);
    return structuredClone(DEFAULT_STATE);
  }
  const raw = JSON.parse(readFileSync(STATE_PATH, "utf-8")) as Partial<LanUnionState>;
  return {
    nextId: typeof raw.nextId === "number" ? raw.nextId : DEFAULT_STATE.nextId,
    nextSkuSeq: typeof raw.nextSkuSeq === "number" ? raw.nextSkuSeq : DEFAULT_STATE.nextSkuSeq,
    articulToSku:
      raw.articulToSku && typeof raw.articulToSku === "object" ? { ...raw.articulToSku } : {},
    articulToId:
      raw.articulToId && typeof raw.articulToId === "object" ? { ...raw.articulToId } : {},
  };
}

export function writeState(state: LanUnionState): void {
  ensureDir();
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf-8");
}

export function readSectionMap(): SectionMap {
  ensureDir();
  if (!existsSync(SECTION_MAP_PATH)) return {};
  return JSON.parse(readFileSync(SECTION_MAP_PATH, "utf-8")) as SectionMap;
}

export function writeSectionMap(map: SectionMap): void {
  ensureDir();
  writeFileSync(SECTION_MAP_PATH, JSON.stringify(map, null, 2), "utf-8");
}

export function readLanUnionProducts(): ProductRaw[] {
  if (!existsSync(PRODUCTS_PATH)) return [];
  const raw = readFileSync(PRODUCTS_PATH, "utf-8").trim();
  if (!raw) return [];
  return JSON.parse(raw) as ProductRaw[];
}

export function writeLanUnionProducts(products: ProductRaw[]): void {
  writeFileSync(PRODUCTS_PATH, JSON.stringify(products, null, 2), "utf-8");
}

export function readSections(): SectionRaw[] {
  return JSON.parse(readFileSync(SECTIONS_PATH, "utf-8")) as SectionRaw[];
}

export function writeSections(sections: SectionRaw[]): void {
  const previous = existsSync(SECTIONS_PATH) ? readSections() : [];
  const byId = new Map<number, SectionRaw>();
  for (const section of previous) byId.set(section.id, section);
  for (const section of sections) byId.set(section.id, section);
  const merged = [...byId.values()].sort((a, b) => a.id - b.id);
  writeFileSync(SECTIONS_PATH, JSON.stringify(merged, null, 2), "utf-8");
}

export function readOccupiedSkus(): Set<string> {
  const set = new Set<string>();
  for (const filePath of [
    SSD_PRODUCTS_PATH,
    MICROINFORM_PRODUCTS_PATH,
    CONCEPT_PRODUCTS_PATH,
    PRODUCTS_PATH,
  ]) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, "utf-8").trim();
    if (!raw || raw.startsWith("version https://git-lfs.github.com/spec/v1")) continue;
    try {
      const products = JSON.parse(raw) as ProductRaw[];
      for (const product of products) {
        if (typeof product.sku === "string" && product.sku) set.add(product.sku);
      }
    } catch {
      /* skip broken file */
    }
  }
  return set;
}

export function statusToTimeDelivery(
  status: string,
  settings: LanUnionSettings = readSettings(),
): string {
  const key = String(status || "").trim();
  if (!key) return "";
  return settings.statusDeliveryMap[key] || "";
}

export function shouldSkipStatus(
  status: string,
  settings: LanUnionSettings = readSettings(),
): boolean {
  const key = String(status || "").trim().toLowerCase();
  return settings.skipStatuses.some((s) => s.trim().toLowerCase() === key);
}
