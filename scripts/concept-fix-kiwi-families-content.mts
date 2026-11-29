/**
 * Wire KIWI priced families: mods table with price+SKU link, soputst, title fixes.
 * Does NOT hide priced sellable variants (unlike EXFO).
 *
 * Usage: npx --yes tsx scripts/concept-fix-kiwi-families-content.mts
 */
import {
  applyKiwiAccessories,
  applyKiwiPricedFamily,
  formatKiwiDisplayName,
  hideKiwiHollowProducts,
  type KiwiFamilyMember,
} from "../lib/concept/kiwi-content";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const products = readConceptProducts();
const report: Array<{ family: string; linked: string[]; missing: string[] }> = [];

function wire(family: string, members: KiwiFamilyMember[]) {
  const result = applyKiwiPricedFamily(products, members);
  report.push({ family, ...result });
}

// --- SKS: 3130 / 3140 kits, RF 9100 ---
wire("3130", [
  {
    articul: "3130 KIT 1",
    description: "Базовый комплект анализатора Gigabit Ethernet",
    name: formatKiwiDisplayName(
      "Анализатор Gigabit Ethernet",
      "KIWI-3130 KIT 1",
      "— базовый комплект",
    ),
  },
  {
    articul: "3130 KIT 2",
    description: "Расширенный комплект анализатора Gigabit Ethernet",
    name: formatKiwiDisplayName(
      "Анализатор Gigabit Ethernet",
      "KIWI-3130 KIT 2",
      "— расширенный комплект",
    ),
  },
]);

wire("3140", [
  {
    articul: "3140 KIT 1",
    description: "Базовый комплект анализатора 10G Ethernet",
    name: formatKiwiDisplayName(
      "Анализатор 10G Ethernet",
      "KIWI-3140 KIT 1",
      "— базовый комплект",
    ),
  },
  {
    articul: "3140 KIT 2",
    description: "Расширенный комплект анализатора 10G Ethernet",
    name: formatKiwiDisplayName(
      "Анализатор 10G Ethernet",
      "KIWI-3140 KIT 2",
      "— расширенный комплект",
    ),
  },
]);

wire("9100", [
  {
    articul: "9100",
    description: "Анализатор АФУ, базовый (1 МГц–4 ГГц)",
    name: formatKiwiDisplayName("Анализатор АФУ", "KIWI-9100", "1 МГц–4 ГГц"),
  },
  {
    articul: "9100A",
    description: "Анализатор АФУ, модификация A",
    name: formatKiwiDisplayName("Анализатор АФУ", "KIWI-9100A"),
  },
  {
    articul: "9100B",
    description: "Анализатор АФУ, модификация B",
    name: formatKiwiDisplayName("Анализатор АФУ", "KIWI-9100B"),
  },
]);

// --- OTDR: one family per series (bases + priced options) ---
wire("72xx", [
  ...["7212", "7222", "7231", "7232"].map((a) => ({
    articul: a,
    description: `Оптический рефлектометр ${a}`,
    name: formatKiwiDisplayName("Оптический рефлектометр", `KIWI-${a}`),
  })),
  { articul: "VFL", description: "Опция: визуальный детектор повреждений (VFL) для 72XX" },
  {
    articul: "VPM2X-XX",
    description: "Опция: детектор повреждений + измеритель мощности для 72XX",
  },
  { articul: "RF", description: "Опция: беспроводные интерфейсы Wi‑Fi + Bluetooth для 72XX" },
]);

wire("73xx", [
  ...["7300", "7310", "7311", "7320", "7322"].map((a) => ({
    articul: a,
    description: `Оптический рефлектометр ${a}`,
    name: formatKiwiDisplayName("Оптический рефлектометр", `KIWI-${a}`),
  })),
]);

wire("74xx", [
  ...["7430", "7431", "7440", "7441", "7450", "7451", "7460", "7461"].map((a) => ({
    articul: a,
    description: `Оптический рефлектометр ${a}`,
    name: formatKiwiDisplayName("Оптический рефлектометр", `KIWI-${a}`),
  })),
  { articul: "LS", description: "Опция: источник излучения через порт рефлектометра (74XX)" },
  { articul: "PM", description: "Опция: измеритель мощности (74XX)" },
  { articul: "FP", description: "Опция: видеомикроскоп (74XX)" },
  { articul: "LM", description: "Опция: интеллектуальный анализ линии (74XX)" },
]);

// --- Sources / VFL ---
wire("4200", [
  { articul: "4200", description: "Источник излучения SM (базовая)" },
  { articul: "4201", description: "Источник излучения SM (вариант 4201)" },
]);
wire("4210", [
  { articul: "4210", description: "Источник излучения MM (базовая)" },
  { articul: "4211", description: "Источник излучения MM (вариант 4211)" },
]);
wire("422x", [
  { articul: "4220", description: "Цветной источник, конфигурация 4220" },
  { articul: "4221", description: "Цветной источник, конфигурация 4221" },
  { articul: "4222", description: "Цветной источник, конфигурация 4222" },
  { articul: "4223", description: "Цветной источник, конфигурация 4223" },
  { articul: "4224", description: "Цветной источник, конфигурация 4224" },
  { articul: "4225", description: "Цветной источник, конфигурация 4225" },
  { articul: "4226", description: "Цветной источник, конфигурация 4226" },
]);
wire("4400", [
  { articul: "4400", description: "Оптический тестер / источник 4400" },
  { articul: "4401", description: "Оптический тестер / источник 4401" },
]);

wire("4100-vfl", [
  {
    articul: "4100",
    description: "VFL 650 нм, 1 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4100",
      "650 нм, 1 мВт",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "1 мВт" },
    ],
  },
  {
    articul: "4101",
    description: "VFL 650 нм, 10 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4101",
      "650 нм, 10 мВт",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "10 мВт" },
    ],
  },
  {
    articul: "4103",
    description: "VFL 650 нм, 20 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4103",
      "650 нм, 20 мВт",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "20 мВт" },
    ],
  },
  {
    articul: "4105",
    description: "VFL 650 нм, 30 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4105",
      "650 нм, 30 мВт",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "30 мВт" },
    ],
  },
]);

wire("411x-powerbank", [
  {
    articul: "4111",
    description: "VFL + Powerbank + LED, 10 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4111",
      "650 нм, 10 мВт, Powerbank, LED",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL + Powerbank" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "10 мВт" },
    ],
  },
  {
    articul: "4113",
    description: "VFL + Powerbank + LED, 20 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4113",
      "650 нм, 20 мВт, Powerbank, LED",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL + Powerbank" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "20 мВт" },
    ],
  },
  {
    articul: "4115",
    description: "VFL + Powerbank + LED, 30 мВт",
    name: formatKiwiDisplayName(
      "Детектор повреждений",
      "KIWI-4115",
      "650 нм, 30 мВт, Powerbank, LED",
    ),
    chars: [
      { name: "Тип прибора", value: "VFL + Powerbank" },
      { name: "Длина волны", value: "650 нм" },
      { name: "Мощность", value: "30 мВт" },
    ],
  },
]);

wire("435x", [
  { articul: "4350", description: "OPM −70…+10 дБм + VFL" },
  { articul: "4350N", description: "OPM −70…+10 дБм + VFL (Net Test)" },
  { articul: "4351", description: "OPM −50…+26 дБм + VFL" },
  { articul: "4351N", description: "OPM −50…+26 дБм + VFL (Net Test)" },
]);

wire("445x", [
  { articul: "4451", description: "Оптический тестер 1310/1550 нм + VFL" },
  { articul: "4453", description: "Оптический тестер 1310/1490/1550 нм + VFL" },
  { articul: "4455", description: "Оптический тестер 1310/1550/1650 нм + VFL" },
]);

// --- OPM / attenuators / microscopes / splicers ---
wire("4300", [
  { articul: "4300", description: "Измеритель мощности 4300" },
  { articul: "4301", description: "Измеритель мощности 4301" },
]);
wire("4320", [
  { articul: "4320", description: "Измеритель мощности 4320" },
  { articul: "4321", description: "Измеритель мощности 4321" },
]);
wire("4900", [
  { articul: "4900-40", description: "Аттенюатор, диапазон −40 дБ" },
  { articul: "4900", description: "Аттенюатор, базовая конфигурация" },
  { articul: "4900-80", description: "Аттенюатор, диапазон −80 дБ" },
  { articul: "4900-PC", description: "Опция / комплектация PC для 4900" },
]);
wire("4820", [
  { articul: "4820-200", description: "Микроскоп ×200" },
  { articul: "4820-400", description: "Микроскоп ×400" },
]);
wire("6555", [
  { articul: "6555-1", description: "Сварочный аппарат, 1 нагреватель" },
  { articul: "6555-2", description: "Сварочный аппарат, 2 нагревателя" },
]);

// --- Active fiber identifiers (FID) ---
wire("460x", [
  { articul: "4600", description: "Идентификатор активного волокна (базовый)" },
  {
    articul: "4602",
    description: "Идентификатор + встроенный детектор повреждений 10 мВт",
  },
  {
    articul: "4603",
    description: "Идентификатор + OPM −70…+10 дБм",
  },
  {
    articul: "4604",
    description: "Идентификатор + OPM −50…+20 дБм",
  },
]);
wire("461x", [
  { articul: "4610", description: "Идентификатор активного волокна (базовый)" },
  { articul: "4611", description: "Идентификатор + VFL 10 мВт" },
  { articul: "4613", description: "Идентификатор + измеритель мощности" },
]);

const hidden = hideKiwiHollowProducts(products);
const accessories = applyKiwiAccessories(products);
writeConceptProducts(products);

console.log(
  JSON.stringify(
    {
      families: report.length,
      linkedFamilies: report.filter((r) => r.linked.length >= 2).length,
      missingSample: report
        .filter((r) => r.missing.length)
        .slice(0, 20)
        .map((r) => ({ family: r.family, missing: r.missing })),
      hiddenHollow: hidden,
      accessories,
      sample: report
        .filter((r) => ["3130", "4100-vfl", "4900", "422x"].includes(r.family))
        .map((r) => ({ family: r.family, linked: r.linked.length, missing: r.missing })),
    },
    null,
    2,
  ),
);
