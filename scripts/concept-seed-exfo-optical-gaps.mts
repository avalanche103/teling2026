/**
 * Seed EXFO optical gap products (no RU description):
 * chars + modifications from EN specs; visible immediately.
 *
 * Usage: npx --yes tsx scripts/concept-seed-exfo-optical-gaps.mts
 */
import {
  buildExfoModificationsHtml,
  EXFO_PLATFORM_MODULE_COMPAT,
  isExfoModularPlatform,
  modularFamilyModel,
} from "../lib/concept/exfo-content";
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

const GAPS: GapSpec[] = [
  {
    articul: "AXS-120",
    sectionId: 489,
    name: "Оптический рефлектометр EXFO AXS-120",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/otdr-iolm/axs-120/",
    chars: [
      { name: "Тип прибора", value: "Компактный OTDR (access / last-mile)" },
      { name: "Длины волн", value: "1310 / 1550 нм" },
      { name: "Динамический диапазон", value: "35 / 33 дБ" },
      { name: "Event dead zone", value: "0,8 м" },
      { name: "Attenuation dead zone", value: "3,5 м" },
      { name: "PON dead zone", value: "35 м" },
      { name: "Экран", value: "4″ outdoor touchscreen" },
      { name: "Встроено", value: "VFL, inline source, power checker" },
      { name: "Коннектор", value: "Swap-Out (field-replaceable)" },
      { name: "iOLM", value: "Нет" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "AXS-130",
    sectionId: 489,
    name: "Оптический рефлектометр EXFO AXS-130",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/otdr-iolm/axs-130/",
    chars: [
      { name: "Тип прибора", value: "Компактный OTDR (FTTx / PON / metro)" },
      { name: "Динамический диапазон", value: "до 42 / 40 / 39 дБ" },
      { name: "PON", value: "До 1×128 splitter" },
      { name: "Тестирование", value: "Live и dark fiber" },
      { name: "Встроено", value: "VFL, light source, power checker" },
      { name: "Коннектор", value: "Swap-Out (field-replaceable)" },
      { name: "iOLM", value: "Ready (FTTH)" },
      { name: "OLM", value: "Да" },
      { name: "EXFO Exchange", value: "Да" },
    ],
  },
  {
    articul: "FTB-LITE-750D",
    sectionId: 489,
    name: "Оптический рефлектометр EXFO FTB Lite 750D",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/otdr-iolm/ftb-lite-750d/",
    chars: [
      { name: "Тип прибора", value: "Connected metro / longhaul OTDR" },
      { name: "Серия", value: "FTB Lite 700D" },
      { name: "Назначение", value: "Metro, middle-mile, longhaul, DCI" },
      { name: "Динамический диапазон", value: "до ~50 дБ (см. конфигурацию)" },
      { name: "Event dead zone", value: "0,5 м (типично для 750D)" },
      { name: "Связность", value: "Always-on / EXFO Exchange" },
      { name: "Коннектор", value: "Swap-Out" },
    ],
    mods: [
      {
        model: "FTB Lite 750D",
        description: "Metro/longhaul connected OTDR (актуальная замена Lite 750C)",
      },
    ],
  },
  {
    articul: "PXM-LXM",
    sectionId: 490,
    name: "Оптический тестер EXFO PXM/LXM",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/optical-loss-test-kits/pxm-lxm/",
    chars: [
      { name: "Тип прибора", value: "Duplex / multi-fiber OLTS (Tier-1)" },
      { name: "Измерения", value: "IL, длина, полярность" },
      { name: "FasTesT", value: "2 длины волны за ~1 с" },
      { name: "Волокна", value: "Duplex и MPO до 24 (32/48 через loopback)" },
      { name: "Адаптеры", value: "Click-Out (MDC, SN, LC, MPO, MMC)" },
      { name: "Длины волн source", value: "850/1300 или 1310/1550 нм" },
      { name: "Экран", value: "4″ color touchscreen" },
      { name: "VFL", value: "In-line на LXM" },
      { name: "EXFO Exchange", value: "Да" },
    ],
    mods: [
      { model: "PXM", description: "Измеритель мощности duplex / multi-fiber" },
      { model: "LXM", description: "Источник SM или MM + in-line VFL" },
      { model: "PXM/LXM kit", description: "Комплект для Tier-1 сертификации" },
    ],
  },
  {
    articul: "PPM1",
    sectionId: 491,
    name: "Измеритель оптической мощности PON EXFO PPM1",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/power-meters/ppm1/",
    chars: [
      { name: "Тип прибора", value: "PON service-activation power meter" },
      { name: "Назначение", value: "Активация PON + broadband" },
      { name: "Слои", value: "Dual-layer (PON + broadband)" },
      { name: "Серия", value: "PPM (рядом с PPM-350D)" },
    ],
  },
  {
    articul: "FLS-170",
    sectionId: 493,
    name: "Визуальный локатор повреждений EXFO FLS-170",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/visual-fault-locators/fls-170/",
    chars: [
      { name: "Тип прибора", value: "VFL (pocket)" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Волокно", value: "SM и MM" },
      { name: "Дальность", value: "до 7 км" },
      { name: "Назначение", value: "Обрывы, изгибы, неисправные разъёмы и сварки" },
    ],
  },
  {
    articul: "FIP-500",
    sectionId: 496,
    name: "Видеомикроскоп EXFO FIP-500",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/fiber-inspection/fip-500/",
    chars: [
      { name: "Тип прибора", value: "Автономный AI fiber inspection scope" },
      { name: "Разъёмы", value: "Simplex, duplex, multi-fiber / MPO" },
      { name: "Анализ", value: "AI endface, zero-button" },
      { name: "Связность", value: "Wireless / автономный" },
      { name: "Хранение", value: "Onboard + автосохранение" },
      { name: "Камера", value: "5 MP CMOS" },
      { name: "Pass/fail", value: "Да (автоматически)" },
    ],
  },
  {
    articul: "FIP-210",
    sectionId: 496,
    name: "Прибор для проверки разъемов EXFO FIP-210",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/fiber-inspection/fip-200-210/",
    chars: [
      { name: "Тип прибора", value: "Connector Checker™" },
      { name: "Назначение", value: "Broadband service activation" },
      { name: "Результат", value: "Pass/fail + 5-bar LED" },
      { name: "Серия", value: "FIP-200 / 210" },
    ],
    mods: [
      { model: "FIP-200", description: "Базовая модель Connector Checker" },
      { model: "FIP-210", description: "Расширенная модель серии" },
    ],
  },
  {
    articul: "FTB-DUO",
    sectionId: 684,
    name: "Модульная платформа EXFO FTB Duo",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/modular-test-platforms/ftb-duo/",
    chars: [
      { name: "Вид оборудования", value: "Платформа" },
      { name: "Тип", value: "Connected dual-slot field platform" },
      { name: "Слоты", value: "2" },
      { name: "Назначение", value: "Field installation и maintenance" },
      { name: "Связность", value: "Mobile-connected" },
    ],
  },
  {
    articul: "FTBX-750D",
    sectionId: 684,
    name: "Модуль оптического рефлектометра EXFO FTBx-750D",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/otdr-iolm/ftbx-750d/",
    chars: [
      { name: "Вид оборудования", value: "Модуль OTDR" },
      { name: "Назначение", value: "Metro / longhaul OTDR module" },
      { name: "Динамический диапазон", value: "до 50 дБ" },
      { name: "Event dead zone", value: "0,5 м" },
      { name: "Применения", value: "Metro, middle-mile, longhaul, DCI" },
      { name: "Форм-фактор", value: "FTBx" },
    ],
  },
  {
    articul: "FTBX-945",
    sectionId: 684,
    name: "Модуль оптического тестера EXFO FTBx-945",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/optical-loss-test-kits/ftbx-945/",
    chars: [
      { name: "Вид оборудования", value: "Модуль OLTS" },
      { name: "Тип", value: "Fiber Certifier / Telco OLTS" },
      { name: "FasTesT", value: "2 волокна × 2 λ менее 3–5 с" },
      { name: "Измерения", value: "IL, ORL, длина" },
      { name: "Форм-фактор", value: "FTBx" },
    ],
    mods: [
      {
        model: "FTBx-945 Fiber Certifier",
        description: "Tier-1 для ЦОД / enterprise",
      },
      {
        model: "FTBx-945 Telco",
        description: "FTTx / telecom, bidirectional FasTesT",
      },
    ],
  },
  {
    articul: "FTBX-88460",
    sectionId: 684,
    name: "Модуль анализатора транспортных сетей EXFO FTBx-88460",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/ftbx-88460/",
    chars: [
      { name: "Вид оборудования", value: "Модуль анализатора транспорта" },
      { name: "Скорости", value: "1G–400G" },
      { name: "Coherent", value: "400G ZR / ZR+" },
      { name: "Назначение", value: "Field 400G multiservice" },
      { name: "Форм-фактор", value: "FTBx" },
    ],
  },
  {
    articul: "FTBX-88480",
    sectionId: 684,
    name: "Модуль анализатора транспортных сетей EXFO FTBx-88480",
    enUrl: "https://www.exfo.com/en/products/field-network-testing/ethernet-testing/ftbx-88480/",
    chars: [
      { name: "Вид оборудования", value: "Модуль анализатора транспорта" },
      { name: "Скорости", value: "1G–400G, 800G-ready" },
      { name: "Порты", value: "Dual-port" },
      { name: "Coherent", value: "400ZR / 400ZR+" },
      { name: "OTS", value: "Open Transceiver System" },
      { name: "Форм-фактор", value: "FTBx" },
    ],
    mods: [
      { model: "FTBx-88480", description: "Dual-port 1G–400G, upgradeable to 800G" },
      { model: "FTBx-88481", description: "Вариант серии 88480 (см. ordering)" },
    ],
  },
];

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const products = readConceptProducts();
const state = readState();
const sections = readSections();
const bySection = new Map(sections.map((s) => [s.id, s]));
const occupiedSkus = new Set(products.map((p) => p.sku));

const created: string[] = [];
const updated: string[] = [];
const skipped: string[] = [];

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
    // Publish immediately — curated seed, not pending import queue.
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

// Refresh soputst for platforms that gained new module families.
const familyToSku = new Map<string, string>();
for (const p of products) {
  if (p.section_id !== 684 || !p.visible) continue;
  if (String(p.vendor || p.metadata?.brand || "").toUpperCase() !== "EXFO") continue;
  const family = modularFamilyModel(String(p.metadata?.articul || ""), p.name || "");
  familyToSku.set(family, p.sku);
}

for (const platform of Object.keys(EXFO_PLATFORM_MODULE_COMPAT)) {
  const platformSku = familyToSku.get(platform);
  if (!platformSku) continue;
  const moduleSkus = (EXFO_PLATFORM_MODULE_COMPAT[platform] || [])
    .map((f) => familyToSku.get(f))
    .filter((sku): sku is string => Boolean(sku) && sku !== platformSku);
  const platformProduct = products.find((p) => p.sku === platformSku);
  if (platformProduct?.metadata) {
    platformProduct.metadata = {
      ...platformProduct.metadata,
      soputst: [...new Set(moduleSkus)],
    };
  }
  for (const modFamily of EXFO_PLATFORM_MODULE_COMPAT[platform] || []) {
    const modSku = familyToSku.get(modFamily);
    if (!modSku || modSku === platformSku) continue;
    const modProduct = products.find((p) => p.sku === modSku);
    if (!modProduct?.metadata) continue;
    const existing = Array.isArray(modProduct.metadata.soputst)
      ? [...modProduct.metadata.soputst]
      : [];
    if (!existing.includes(platformSku)) {
      modProduct.metadata = {
        ...modProduct.metadata,
        soputst: [...existing, platformSku],
      };
    }
  }
}

writeConceptProducts(products);
writeState(state);

console.log(
  JSON.stringify(
    {
      created,
      updated,
      skipped,
      sample: created.concat(updated).slice(0, 20),
      platformsWithNewLinks: products
        .filter(
          (p) =>
            p.visible &&
            p.section_id === 684 &&
            isExfoModularPlatform(String(p.metadata?.articul || ""), p.name),
        )
        .filter((p) => ["FTB-DUO", "FTB-2", "FTB-4"].includes(String(p.metadata?.articul)))
        .map((p) => ({
          art: p.metadata?.articul,
          soputst: (p.metadata?.soputst || []).length,
        })),
    },
    null,
    2,
  ),
);
