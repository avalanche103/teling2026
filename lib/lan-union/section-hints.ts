import { slugify } from "@/lib/slugify";
import type { SectionMap, SectionMapAction } from "./store";

/** Каталог СКС — витая пара / панели / патч-корды / фурнитура и полки после сплита. */
export const SECTION_TWISTED_PAIR = 512;
export const SECTION_PATCH_PANELS = 513;
export const SECTION_PATCH_CORDS = 514;
export const SECTION_SCS_FURNITURE = 515;
export const SECTION_KEYSTONE = 686;
export const SECTION_RJ45_CONNECTORS = 687;
export const SECTION_WORKPLACES = 688;
export const SECTION_FACEPLATES = 689;
export const SCS_PARENT_ID = 281;

/**
 * True when a price-list category heading belongs to optical / FO assortment.
 * Used both for whole `2.*` block and optical pockets inside `4.*`.
 */
export function isOpticalSectionTitle(title: string): boolean {
  const t = String(title || "").trim();
  if (!t) return false;
  if (/^\s*2([.\s]|$)/.test(t)) return true;
  if (/^\s*4\.20\b|^\s*4\.55\b/i.test(t)) return true;
  if (/\bВО\b|волокон|оптическ/i.test(t) && !/без\s+оптик/i.test(t)) return true;
  return false;
}

/**
 * True when the current category path is copper SCS we want to place.
 * Keep: 1.*, 3.*, copper 4.*, 5.*, 6.*. Skip: 2.* and optical 4.*.
 */
export function isCopperScsSectionTitle(title: string): boolean {
  const t = String(title || "").trim();
  if (!t) return false;
  if (isOpticalSectionTitle(t)) return false;
  if (/^\s*1([.\s]|$)/.test(t)) return true;
  if (/^\s*3([.\s]|$)/.test(t)) return true;
  if (/^\s*4([.\s]|$)/.test(t)) return true;
  if (/^\s*5([.\s]|$)/.test(t)) return true;
  if (/^\s*6([.\s]|$)/.test(t)) return true;
  // Root copper banner without numeric prefix.
  if (/медн|структурированн|лан\s*юнион.*скс|скс/i.test(t) && !isOpticalSectionTitle(t)) {
    return true;
  }
  return false;
}

export function sectionSlugFromTitle(title: string): string {
  const base = slugify(String(title || "").replace(/\+/g, " plus "));
  const underscored = base.replace(/-/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return underscored || "section";
}

/** Default catalog section for a Lan Union copper price-list category title. */
export function defaultSectionIdForTitle(title: string): number | null {
  if (!isCopperScsSectionTitle(title)) return null;
  const t = title.trim();

  // 1.1x copper cable (1.10, 1.11, 1.12…)
  if (/^\s*1\.1\d*/.test(t) || /медн\w*\s+кабел|витая\s+пар/i.test(t)) {
    return SECTION_TWISTED_PAIR;
  }
  // 1.2x panels
  if (/^\s*1\.2\d*/.test(t) || /панел\w*\s+коммутац|патч-?панел/i.test(t)) {
    return SECTION_PATCH_PANELS;
  }
  // 1.4x patch cords
  if (/^\s*1\.4\d*/.test(t) || /шнур\w*\s+коммутац|патч-?корд/i.test(t)) {
    return SECTION_PATCH_CORDS;
  }
  // 1.3x Keystone modules (+ stubs in 1.35; IP68 couplings overridden at product level)
  if (/^\s*1\.3\d*/.test(t) || /keystone|модул\w*\s+коммутац/i.test(t)) {
    return SECTION_KEYSTONE;
  }
  // 1.5x RJ-45 connectors / boots
  if (/^\s*1\.5\d*/.test(t) || /коннектор|колпач/i.test(t)) {
    return SECTION_RJ45_CONNECTORS;
  }
  // 4.1 workplaces
  if (/^\s*4\.1\d*/.test(t) || /рабоч\w*\s+мест/i.test(t)) {
    return SECTION_WORKPLACES;
  }
  // 4.30 wall sockets + 4.5/4.6 faceplates / frames / inserts
  if (
    /^\s*4\.30\b/.test(t) ||
    /^\s*4\.[56]\d*/.test(t) ||
    /розеток|розеточ|накладн\w*\s+розет|лицева\w*\s+панел|рамк|вставк/i.test(t)
  ) {
    return SECTION_FACEPLATES;
  }
  // Leftover furniture: 3 DIN, 4.40 boxes, 5 tools, 6 ties/marking
  if (
    /^\s*[356]([.\s]|$)/.test(t) ||
    /^\s*4\.40\b/.test(t) ||
    /din|коробк|инструмент|маркиров|стяжк|хомут/i.test(t)
  ) {
    return SECTION_SCS_FURNITURE;
  }
  // Generic copper 1.* / 4.* fallback → furniture leftovers
  if (/^\s*1([.\s]|$)/.test(t) || /^\s*4([.\s]|$)/.test(t)) {
    return SECTION_SCS_FURNITURE;
  }
  return SECTION_SCS_FURNITURE;
}

/**
 * Product-level override after category mapping.
 * IP68 couplings live under XLS `1.35` with Keystone stubs but belong in furniture leftover.
 */
export function overrideSectionIdForProduct(
  sectionId: number,
  productName: string,
): number {
  if (sectionId === SECTION_KEYSTONE && /муфт/i.test(String(productName || ""))) {
    return SECTION_SCS_FURNITURE;
  }
  return sectionId;
}

export function buildDefaultSectionMap(
  sections: Array<{ title: string }>,
): SectionMap {
  const map: SectionMap = {};
  for (const section of sections) {
    const title = section.title;
    if (!isCopperScsSectionTitle(title)) {
      map[title] = { action: "skip" };
      continue;
    }
    const sectionId = defaultSectionIdForTitle(title);
    if (sectionId == null) {
      map[title] = { action: "skip" };
      continue;
    }
    map[title] = { action: "existing", sectionId };
  }
  return map;
}

export function defaultActionForTitle(title: string): SectionMapAction {
  if (!isCopperScsSectionTitle(title)) return { action: "skip" };
  const sectionId = defaultSectionIdForTitle(title);
  if (sectionId == null) return { action: "skip" };
  return { action: "existing", sectionId };
}
