/**
 * Seed EXFO SKS / Ethernet / DSL / RF gaps from exfo.com (no long RU description):
 * chars + optional modifications; visible immediately.
 *
 * Usage: npx --yes tsx scripts/concept-seed-exfo-sks-gaps.mts
 */
import { buildExfoModificationsHtml } from "../lib/concept/exfo-content";
import { buildConceptProduct } from "../lib/concept/build-product";
import {
  readConceptProducts,
  readSections,
  readState,
  writeConceptProducts,
  writeState,
} from "../lib/concept/store";
import type { ProductCharGroup, ProductRaw, SectionRaw } from "../lib/types";

type CharItem = { name: string; value: string };
type ModRow = { model: string; description: string };

interface GapSpec {
  articul: string;
  sectionId: number;
  name: string;
  enUrl: string;
  chars: CharItem[];
  mods?: ModRow[];
}

function charsGroup(items: CharItem[]): ProductCharGroup[] {
  return [{ name: "Характеристики", items }];
}

function withMods(mods?: ModRow[]): string {
  if (!mods?.length) return "";
  return buildExfoModificationsHtml(mods);
}

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const GAPS: GapSpec[] = [
  {
    articul: "EX1",
    sectionId: 677,
    name: "Тестер Ethernet EXFO EX1",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/ex1/",
    chars: [
      { name: "Тип прибора", value: "Карманный FTTH / business services tester" },
      { name: "Ethernet", value: "Gigabit Ethernet (full line rate)" },
      { name: "PON", value: "GPON ONT emulation / troubleshooting" },
      { name: "Интерфейсы", value: "RJ45 + optical SFP" },
      { name: "Wi-Fi", value: "802.11 a/b/g/n/ac (2.4 / 5 ГГц)" },
      { name: "Тесты", value: "Speedtest by Ookla, active assurance L3–L7" },
      { name: "Форм-фактор", value: "Handheld / pocket-sized" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "EX10",
    sectionId: 678,
    name: "Тестер Ethernet EXFO EX10",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/ex10/",
    chars: [
      { name: "Тип прибора", value: "Карманный Ethernet / business services tester" },
      { name: "Скорости", value: "До 10 Gigabit Ethernet (см. конфигурацию)" },
      { name: "Назначение", value: "Активация и проверка business / metro Ethernet" },
      { name: "Форм-фактор", value: "Handheld / pocket-sized" },
      { name: "Серия", value: "EX (рядом с EX1)" },
      { name: "EXFO Exchange", value: "Да" },
    ],
    mods: [
      { model: "EX10", description: "Handheld Ethernet tester до 10GE" },
      { model: "EX1", description: "Gigabit / GPON / Wi-Fi companion в той же линейке" },
    ],
  },
  {
    articul: "MAX-840",
    sectionId: 678,
    name: "Тестер Ethernet EXFO MaxTester 840",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/max-840/",
    chars: [
      { name: "Тип прибора", value: "Полевой Ethernet tester (MaxTester)" },
      { name: "Скорости", value: "До 10 Gigabit Ethernet (см. конфигурацию)" },
      { name: "Назначение", value: "Активация, валидация и troubleshooting Ethernet" },
      { name: "Форм-фактор", value: "Handheld MaxTester" },
      { name: "Серия", value: "MaxTester 800" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "MAX-880",
    sectionId: 678,
    name: "Тестер Ethernet EXFO MaxTester 880",
    enUrl:
      "https://www.exfo.com/en/products/field-network-testing/high-speed-product-selector/max-880/",
    chars: [
      { name: "Тип прибора", value: "High-speed Ethernet / transport handheld" },
      { name: "Скорости", value: "Выше 10G (см. конфигурацию MaxTester 880)" },
      { name: "Назначение", value: "Полевое тестирование high-speed Ethernet" },
      { name: "Форм-фактор", value: "Handheld MaxTester" },
      { name: "Серия", value: "MaxTester 800" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "MAX-890",
    sectionId: 678,
    name: "Тестер Ethernet EXFO MaxTester 890",
    enUrl:
      "https://www.exfo.com/en/products/field-network-testing/high-speed-product-selector/max-890/",
    chars: [
      { name: "Тип прибора", value: "High-speed Ethernet / transport handheld" },
      { name: "Скорости", value: "Top-of-line MaxTester 800 (см. конфигурацию)" },
      { name: "Назначение", value: "Полевое тестирование high-speed Ethernet" },
      { name: "Форм-фактор", value: "Handheld MaxTester" },
      { name: "Серия", value: "MaxTester 800" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "MAX-635G",
    sectionId: 676,
    name: "Тестер DSL/IPTV EXFO MaxTester 635G",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/iptv-testing/maxtester-635g/",
    chars: [
      { name: "Тип прибора", value: "Copper / DSL / IPTV handheld tester" },
      { name: "Назначение", value: "Активация и диагностика DSL / IPTV линий" },
      { name: "Среда", value: "Медь (DSL), IPTV services" },
      { name: "Форм-фактор", value: "Handheld MaxTester" },
      { name: "Серия", value: "MaxTester 600 / 635G" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "5GPRO-SPECTRUM",
    sectionId: 680,
    name: "Анализатор спектра EXFO 5GPro Spectrum Analyzer",
    enUrl:
      "https://www.exfo.com/en/products/field-network-testing/5g-testing/5gpro-spectrum-analyzer/",
    chars: [
      { name: "Тип прибора", value: "RF / spectrum analyzer для 5G" },
      { name: "Назначение", value: "Спектральный анализ и RF validation 5G" },
      { name: "Платформа", value: "5GPro family" },
      { name: "Область", value: "Радиочастотные измерения" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "FTB-5GPRO",
    sectionId: 684,
    name: "Платформа EXFO FTB 5GPro",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/ftb-5gpro/",
    chars: [
      { name: "Тип прибора", value: "Модульная платформа 5G / fronthaul / Ethernet" },
      { name: "Назначение", value: "Полевое тестирование 5G и транспортных сервисов" },
      { name: "Форм-фактор", value: "FTB platform" },
      { name: "Семейство", value: "5GPro" },
      { name: "EXFO Exchange", value: "Да" },
    ],
    mods: [
      {
        model: "FTB 5GPro",
        description: "Платформа; спектр — отдельный модуль 5GPro Spectrum Analyzer",
      },
    ],
  },
  {
    articul: "FTBX-88481",
    sectionId: 684,
    name: "Модуль анализатора транспортных сетей EXFO FTBx-88481",
    enUrl:
      "https://www.exfo.com/en/products/field-network-testing/high-speed-product-selector/ftbx-88481/",
    chars: [
      { name: "Тип прибора", value: "Модуль high-speed / transport (FTBx)" },
      { name: "Серия", value: "FTBx-88480 family" },
      { name: "Скорости", value: "См. конфигурацию FTBx-88481" },
      { name: "Форм-фактор", value: "FTBx module" },
      { name: "Платформы", value: "FTB / LTB (см. совместимость)" },
    ],
    mods: [
      { model: "FTBx-88481", description: "Вариант серии 88480 (см. ordering guide)" },
      { model: "FTBx-88480", description: "Базовая dual-port 1G–400G линейка" },
    ],
  },
  {
    articul: "FTBX-88811",
    sectionId: 684,
    name: "Модуль анализатора транспортных сетей EXFO FTBx-88811",
    enUrl:
      "https://www.exfo.com/en/products/field-network-testing/high-speed-product-selector/ftbx-88811/",
    chars: [
      { name: "Тип прибора", value: "Модуль high-speed / transport (FTBx)" },
      { name: "Серия", value: "FTBx-88810 / 88811" },
      { name: "Скорости", value: "См. конфигурацию FTBx-88811" },
      { name: "Форм-фактор", value: "FTBx module" },
      { name: "Платформы", value: "FTB / LTB (см. совместимость)" },
    ],
  },
];

const products = readConceptProducts();
const state = readState();
const sections = readSections();
const bySection = new Map(sections.map((s) => [s.id, s]));
const occupiedSkus = new Set(products.map((p) => p.sku));

const created: string[] = [];
const updated: string[] = [];

for (const gap of GAPS) {
  const section = bySection.get(gap.sectionId) as SectionRaw | undefined;
  if (!section) throw new Error(`missing section ${gap.sectionId}`);

  const artKey = `EXFO::${gap.articul}`;
  const existingSku = state.articulToSku[artKey] || state.articulToSku[gap.articul];
  let product: ProductRaw | undefined = existingSku
    ? products.find((p) => p.sku === existingSku)
    : products.find(
        (p) =>
          String(p.metadata?.articul || "").toUpperCase() === gap.articul &&
          String(p.vendor || "").toUpperCase() === "EXFO",
      );

  const description = withMods(gap.mods);
  const chars = charsGroup(gap.chars);

  if (!product) {
    product = buildConceptProduct({
      vendor: "EXFO",
      articul: gap.articul,
      name: gap.name,
      usd: null,
      section,
      sectionTitle: "EXFO",
      sourceUrl: gap.enUrl,
      descriptionRaw: description,
      usdToBynRate: 1,
      markupPercent: 0,
      state,
      occupiedSkus,
      priceOnRequest: true,
    });
    product.visible = true;
    delete product.metadata.import_status;
    product.name = gap.name;
    product.original_name = gap.name;
    product.metadata = {
      ...product.metadata,
      articul: gap.articul,
      url: gap.enUrl,
      exfo_en_url: gap.enUrl,
      description,
      chars,
      type: section.name,
      sections: [section.id],
      updated: nowStamp(),
    };
    products.push(product);
    created.push(`${product.sku} ${gap.articul}`);
  } else {
    product.visible = true;
    product.name = gap.name;
    product.original_name = gap.name;
    product.custom_name = null;
    product.section_id = gap.sectionId;
    product.section_name = section.name;
    delete product.metadata.import_status;
    product.metadata = {
      ...product.metadata,
      articul: gap.articul,
      brand: "EXFO",
      type: section.name,
      sections: [gap.sectionId],
      url: gap.enUrl || product.metadata.url,
      exfo_en_url: gap.enUrl,
      description,
      chars,
      updated: nowStamp(),
    };
    updated.push(`${product.sku} ${gap.articul}`);
  }
}

writeConceptProducts(products);
writeState(state);

console.log(JSON.stringify({ created, updated }, null, 2));
