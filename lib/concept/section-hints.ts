import { slugify } from "@/lib/slugify";
import type { SectionMap, SectionMapAction } from "./store";

/** SKS group «Измерительное оборудование для СКС» (not fiber optics / 282). */
export const NETWORK_TEST_PARENT_ID = 682;

/** Platforms + plug-in modules under ВОЛС instruments. */
export const MODULAR_SOLUTIONS_SECTION_ID = 684;

/** Batteries, bags, adapters/connectors for instruments — not fiber consumables. */
export const INSTRUMENT_SPARES_SECTION_ID = 685;

/**
 * Public catalog slug for a new section (SSD style: latin + underscore).
 * Must never include supplier markers like "concept".
 */
export function sectionSlugFromTitle(title: string): string {
  const base = slugify(String(title || "").replace(/\+/g, " plus "));
  const underscored = base.replace(/-/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return underscored || "section";
}

function isNetworkTestPriceSection(title: string): boolean {
  const t = title.toLowerCase();
  return (
    /\be1\b/.test(t) ||
    /adsl|vdsl/.test(t) ||
    /gigabit\s*ethernet|10g\s*ethernet|анализатор.*ethernet/.test(t) ||
    /радиочастот|афу|\brf\b/.test(t)
  );
}

/**
 * Weld-family consumables / ZIP (electrodes, batteries, power cords/PSU) — not full splicers/kits.
 * Shared by Concept refine and SSD reclassify.
 */
export function isWeldFamilySpare(articul: string, name: string): boolean {
  const blob = `${articul} ${name}`.toLowerCase().replace(/\s+/g, " ");
  // Full splicers / kits that only mention electrodes or batteries in the BOM.
  if (
    /сварочн\w*\s*аппарат|аппарат\s*сварочн|fusion\s*splicer/.test(blob) ||
    /\bkit\s*[ac]\b|\bkit\s*[a-z0-9]*\b.*скалыв|комплект\s+со\s+скалыв/.test(blob)
  ) {
    return false;
  }
  // Electrodes (KIWI-620x before cleaver 62xx).
  if (/электрод|elct|kiwi-620[0-9]|er-10|s969|ffe-6|\bei-2[34]\b/.test(blob)) {
    return true;
  }
  // Batteries for splicers.
  if (/батаре|аккумулятор|btr-|bu-11|s943/.test(blob)) return true;
  // Power cords / mains adapters for splicers (not fiber connector adapters).
  if (
    /шнур\s*питан|кабель\s*питан|адаптер\s*сетев|блок\s*питан|адаптер\s*питан|dcc-|adc-18/.test(
      blob,
    )
  ) {
    return true;
  }
  return false;
}

/** True when KIWI SKU is a spare (adapter / battery / bag / PSU), not a complete instrument. */
export function isKiwiInstrumentSpare(articul: string, name: string): boolean {
  const art = String(articul || "")
    .toLowerCase()
    .replace(/\s+/g, "");
  const blob = `${articul} ${name}`.toLowerCase().replace(/\s+/g, " ");

  // Cleaning kits mention «адаптеров» but are fiber tools, not instrument ZIP.
  if (/очистк|kit-cln|kit-std|kit-ftth|набор для очистки/.test(blob)) {
    return false;
  }

  if (isWeldFamilySpare(articul, name)) return true;

  // Avoid JS \\b — it does not treat Cyrillic as word chars.
  if (/батаре|аккумулятор|сумка|чехол|-bag|_bag|-btr/.test(blob)) {
    return true;
  }
  // Power supplies / chargers for instruments (not connector adapters).
  if (
    /-adc\b|_adc\b/.test(art) ||
    /блок\s*питан|адаптер\s*питан|зарядн\w*\s*устрой|источник\s*питан/.test(blob)
  ) {
    return true;
  }
  if (/сменн\w*\s+адаптер/.test(blob)) return true;
  if (/адаптер\s+(fc|sc|lc|st|для)/.test(blob)) return true;
  // Connector adapters: KIWI-73XX-FC / KIWI-435X-SC / KIWI-4100-125
  if (/kiwi-\d[\w-]*-(fc|sc|lc|st|upc|apc)\b/.test(art)) return true;
  if (/kiwi-\d[\w-]*-\d{2,4}$/.test(art) && /адаптер|разъем|разъём/.test(blob)) {
    return true;
  }
  return false;
}

/** Default catalog section for a KIWI price-list category title. */
export function defaultSectionIdForKiwiTitle(title: string): number | null {
  const t = title.toLowerCase();
  // Transceivers belong under active network (517), never under optical instruments (282).
  if (/\bsfp\b|\bsfp\+/.test(t) || /модули\s*sfp/.test(t)) return 517;
  if (/рефлектометр/.test(t)) return 489;
  if (/сварк/.test(t)) return 487;
  if (/скалыв|лезви/.test(t)) return 488;
  if (/ethernet|гигабит.*ethernet|10g\s*ethernet/.test(t) && /анализатор|тестер/.test(t)) {
    return 677;
  }
  if (/телефон/.test(t) && /оптич|волок/.test(t)) return 497;
  if (/инструмент.*монтаж|монтаж.*волс/.test(t)) return 485;
  if (/аксессуар|расходн/.test(t)) return 486;
  if (/тестер|измерительн.*оптич|оптическ.*измерит/.test(t)) return 490;
  if (/мощност/.test(t)) return 491;
  // VFL / FID before bare «источник» (title «Источники видимого…»).
  // Prefer .* over \\w — JS \\w does not match Cyrillic letters.
  if (/видимого|\bvfl\b|детектор.*поврежд/.test(t)) return 493;
  if (/идентификатор|активн.*волок|детектор.*активн/.test(t)) return 495;
  if (/источник/.test(t)) return 492;
  if (/микроскоп/.test(t)) return 496;
  if (/аттенюатор/.test(t)) return 494;
  return null;
}

/** Product-only blob (exclude price-list title — «сварки и аксессуары» false-positives). */
function productBlob(articul: string, name: string): string {
  return `${articul} ${name}`.toLowerCase().replace(/\s+/g, " ");
}

/** Refine leaf section from product name/articul when category is broad. */
export function refineSectionId(
  sectionTitle: string,
  articul: string,
  name: string,
  mappedSectionId: number | null,
): number | null {
  const titleBlob = String(sectionTitle || "").toLowerCase();
  const blob = productBlob(articul, name);
  const combined = `${titleBlob} ${blob}`.trim();

  // If the price-list section itself is a network-test leaf, keep mapped section
  // (unless the SKU is clearly a battery/bag/adapter spare).
  if (isKiwiInstrumentSpare(articul, name)) {
    return INSTRUMENT_SPARES_SECTION_ID;
  }
  if (isNetworkTestPriceSection(sectionTitle)) {
    return mappedSectionId;
  }

  // Copper / DSL / Ethernet / RF instruments: never spill into optical tester leaves.
  if (/adsl|vdsl|kiwi-211/.test(combined)) return 676;
  if (/\be1\b|kiwi-1130/.test(combined)) return 675;
  // Unified Ethernet analyzers leaf (was Gigabit 677 + 10G 678).
  if (/10g\s*ethernet|gigabit\s*ethernet|kiwi-3140|kiwi-3130|анализатор.*ethernet|ethernet.*анализатор/.test(combined)) {
    return 677;
  }
  if (/радиочастот|афу|kiwi-9100/.test(combined)) return 680;

  if (/рефлектометр|otdr|kiwi-7[2-4]/.test(blob)) return 489;

  // Weld family: order matters — spares, then cleavers/blades, then splicers.
  // Do NOT match welders from price-title «сварк» alone (that bucket mixes accessories).
  // Electrodes are KIWI-620x; must run before kiwi-62* cleaver series.
  if (isWeldFamilySpare(articul, name)) return INSTRUMENT_SPARES_SECTION_ID;
  if (/скалыв|лезви|kiwi-62|kiwi-63/.test(blob)) return 488;
  if (
    /сварочн\w*\s*аппарат|kiwi-61[0-9]{2}(?!-[a-z0-9])|kiwi-64[0-9]{2}|kiwi-65[0-9]{2}/.test(
      blob,
    ) ||
    (/kiwi-61|kiwi-64|kiwi-65/.test(blob) &&
      !/-btr|-adc|-bag|_bag|электрод|скалыв|лезви/.test(blob))
  ) {
    return 487;
  }

  if (/микроскоп|fip|видеоскоп/.test(blob)) return 496;
  if (/аттенюатор/.test(blob)) return 494;

  // Standalone options stay on mapped leaf; reclassify script hides them from catalog.
  // Avoid \\b — JS word boundaries break on Cyrillic.
  if (/опци/.test(blob)) {
    return mappedSectionId;
  }

  // Fiber talk sets / optical phones (before broad optical-tester mapping).
  if (/оптическ\w*\s+телефон|talk\s*set|переговорн|kiwi-47/.test(blob)) {
    return 497;
  }

  // Optical instrument leaves — class before bare «VFL» substring.
  // 1) FID (active fiber). Damage detectors are VFL, not FID.
  // FID first (4602 may mention «детектор повреждений» as a built-in option).
  if (
    /идентификатор|активн.*волок|детектор.*активн|fid-|fls-241|kiwi-46/.test(blob) &&
    !/kiwi-41/.test(blob)
  ) {
    return 495;
  }
  // 2) Pure VFL / damage detectors (410x) — before OPM/tester that mention VFL.
  if (
    /детектор.*поврежд|kiwi-41/.test(blob) ||
    (/vfl|видимого|fsl/.test(blob) &&
      !/измеритель|мощност|тестер|opm|olts|источник|kiwi-42|kiwi-43|kiwi-44|kiwi-45/.test(
        blob,
      ))
  ) {
    return 493;
  }
  // 3) OPM (incl. models with built-in VFL: 435x).
  if (
    /измеритель.*мощн|power.?meter|\bopm\b|px-?\d|kiwi-43|kiwi-435|kiwi-45[01]0/.test(
      blob,
    ) &&
    !/тестер|olts|kiwi-44|kiwi-445/.test(blob)
  ) {
    return 491;
  }
  // 4) OLS light sources («источник сигнала/излучения», 420x–422x).
  if (
    /источник.*(излуч|сигнал)|light.?source|\bols\b|kiwi-42/.test(blob) &&
    !/тестер|olts/.test(blob)
  ) {
    return 492;
  }
  // 5) Optical testers / OLTS / PON testers (incl. +VFL variants).
  if (/тестер|olts|kiwi-44|kiwi-445|kiwi-451|pon\s*тестер|max-9/.test(blob)) {
    return 490;
  }
  if (/\bsfp\+?|трансив|модул.*sfp/.test(blob)) return 517;
  if (/инструмент|стриппер|kit-std|kit-ftth|kit-cln/.test(blob)) return 485;
  return mappedSectionId;
}

/**
 * Map EXFO SKU → leaf under «Приборы… для ВОЛС».
 * Standalone instruments stay in 489/490/491; platforms/modules → 684; ZIP → 685.
 * Never dump EXFO into fiber accessories (486).
 */
export function defaultSectionIdForExfo(name: string, articul: string): number {
  const blob = `${name} ${articul}`.toLowerCase().replace(/\s+/g, " ");
  const art = String(articul || "")
    .toLowerCase()
    .replace(/\s+/g, "");

  // 1) Modular platforms + plug-in modules (before ZIP — names may mention batteries).
  if (
    /платформ|\bftb-1v2|\bftb-[245]\b|\bftb-500|\bftb.?duo\b|\bltb-|\bosics|\bctp10/.test(
      blob,
    ) ||
    /^ftb-(1v2|[245]|500|duo)/.test(art) ||
    /^ltb-/.test(art) ||
    /^osics/.test(art) ||
    /^ctp10/.test(art)
  ) {
    return MODULAR_SOLUTIONS_SECTION_ID;
  }
  // Any FTBx / legacy FTB-7xxx module family (OTDR, OPM, OLS, OSA, transport, switches).
  if (
    /\bftbx-/.test(blob) ||
    /^ftbx-/.test(art) ||
    /\bftb-7[2-6]\d/.test(blob) ||
    /^ftb-7[2-6]\d/.test(art) ||
    (/модул/.test(blob) && !/\bsfp\b/.test(blob)) ||
    // Avoid matching «определитель» (substring «делитель»).
    /переключател|(?:^|[^а-яёa-z0-9])делитель(?:[^а-яёa-z0-9]|$)|\bftbx-91\d{2}|\bftbx-96\d{2}/.test(
      blob,
    )
  ) {
    return MODULAR_SOLUTIONS_SECTION_ID;
  }

  // 2) Instrument spare parts (batteries, bags, connector adapters).
  // Avoid JS \\b with Cyrillic — match substrings / Latin article prefixes instead.
  if (
    /батаре|аккумулятор|сумка|чехол/.test(blob) ||
    /^(foa|foas|eui|gp-)/.test(art) ||
    /\bgp-10-\d|\bgp-\d{3,5}\b/.test(blob)
  ) {
    return INSTRUMENT_SPARES_SECTION_ID;
  }

  // 3) Standalone handheld instruments.
  // OTDR MAX-7xx / AXS / named reflectometer (not a module — modules caught above).
  if (
    (/\bmax-7\d{2}/.test(blob) ||
      /^max-7\d{2}/.test(art) ||
      /\baxs-\d/.test(blob) ||
      /^axs-\d/.test(art) ||
      /рефлект|otdr|\biolm\b/.test(blob)) &&
    !/модул/.test(blob)
  ) {
    return 489;
  }

  // Handheld optical testers / OLTS / multimeters.
  if (
    /оптическ\w*\s+тестер|\bтестер\b|\bolts\b|\bfiberbasix|\box1\b|optical xplorer|мультиметр|\bpxm\b|\blxm\b/.test(
      blob,
    ) ||
    /\bfot-\d/.test(blob) ||
    /^fot-\d/.test(art) ||
    /^(pxm|lxm)/.test(art) ||
    /\bmax-9\d{2}/.test(blob) ||
    /^max-9\d{2}/.test(art)
  ) {
    return 490;
  }

  // Handheld power meters (not FTBx modules).
  if (
    /измерител[ья]\w*\s+(?:оптическ\w*\s+)?мощн|power.?meter/.test(blob) ||
    /\bfpm-|\bppm-|\bppm1\b|\bpx-?1\b/.test(blob) ||
    /^(fpm|ppm|ppm1|px1)/.test(art)
  ) {
    return 491;
  }

  // VFL / fault locators.
  if (
    /\bvfl\b|видимого излуч|визуальн\w*\s+локатор|определитель поврежден|детектор поврежден|\bfls-14|\bfls-17|\bfls-24/.test(
      blob,
    ) ||
    /^fls-(14|17\d|24\d)/.test(art)
  ) {
    return 493;
  }

  // Light sources (not VFL; FTBx-2150 already modular above).
  if (
    (/источник\w*\s+излуч|light.?source|\bols-|\bfls-|\bt100s/.test(blob) ||
      /^(ols|fls|t100s)/.test(art)) &&
    !/\bvfl\b|видимого/.test(blob)
  ) {
    return 492;
  }

  if (/микроскоп|видеомикроскоп|\bfip-|\bconnector.?max/.test(blob) || /^fip-/.test(art)) {
    return 496;
  }
  if (/аттенюатор|\bvoa\b|\bfva-/.test(blob) || /^fva-/.test(art)) return 494;
  if (
    /идентификатор|live.?fiber|\blfd-|\bдетектор активн/.test(blob) ||
    /^lfd-/.test(art)
  ) {
    return 495;
  }

  // Spectrum / transport analyzers that slipped past FTBx patterns — still modular.
  if (
    /анализатор|спектр|дисперс|power blazer|cwdm|dwdm/.test(blob)
  ) {
    return MODULAR_SOLUTIONS_SECTION_ID;
  }

  // Unknown EXFO: prefer spares over fiber accessories / reflectometers.
  return INSTRUMENT_SPARES_SECTION_ID;
}

export function buildDefaultSectionMap(
  sections: Array<{ title: string; vendor: string }>,
): SectionMap {
  const map: SectionMap = {};
  for (const section of sections) {
    const existingId = defaultSectionIdForKiwiTitle(section.title);
    if (existingId != null) {
      map[section.title] = { action: "existing", sectionId: existingId };
      continue;
    }
    // Copper / Ethernet / RF analyzers — under «Измерительное оборудование для СКС» (682).
    map[section.title] = {
      action: "create",
      name: section.title,
      externalId: sectionSlugFromTitle(section.title),
      parentId: isNetworkTestPriceSection(section.title) ? NETWORK_TEST_PARENT_ID : 282,
      selectedFilters: ["brand", "price"],
    };
  }
  // Synthetic EXFO bucket title used by catalog sync (leaf chosen per SKU).
  map["EXFO"] = { action: "existing", sectionId: 489 };
  return map;
}

export function mappingLabel(action: SectionMapAction): string {
  if (action.action === "skip") return "skip";
  if (action.action === "existing") return `existing:${action.sectionId}`;
  return `create:${action.externalId}`;
}
