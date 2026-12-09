import { readFileSync } from "fs";
import { cacheLanUnionPriceFile } from "../lib/lan-union/price-cache";
import { analyzeLanUnionCatalog, applyLanUnionCatalog } from "../lib/lan-union/sync";
import { readLanUnionProducts } from "../lib/lan-union/store";
import { enrichLanUnionProducts } from "../lib/lan-union/enrich";
import { publishLanUnionProducts } from "../lib/lan-union/pending";

const buf = readFileSync("c:/Users/User/Downloads/23.11.2026_lan_union_price.xls");
const book = cacheLanUnionPriceFile(buf, "23.11.2026_lan_union_price.xls");
console.log(
  JSON.stringify(
    {
      sheet: book.sheetName,
      copper: book.products.length,
      sections: book.sections.length,
      skippedOptical: book.skippedOptical,
      skippedDiscontinued: book.skippedDiscontinued,
      totalSheet: book.totalSheetProducts,
      sample: book.products.slice(0, 3).map((p) => ({
        a: p.articul,
        s: p.status,
        sec: p.sectionTitle,
        rub: p.rub,
      })),
      hasOpticalName: book.products.some((p) => /\bВО\b|оптич/i.test(p.name)),
      statuses: [...new Set(book.products.map((p) => p.status))],
    },
    null,
    2,
  ),
);

const analysis = analyzeLanUnionCatalog(book);
console.log(
  "selected",
  analysis.counts.selectedProducts,
  "skip sections",
  analysis.counts.willSkipSections,
);

const result = applyLanUnionCatalog({ book, sectionMapInput: analysis.sectionMap });
console.log("apply", result);

let products = readLanUnionProducts();
const optical = products.filter((p) =>
  /\bВО\b|оптич/i.test(`${p.name || ""}${p.metadata?.price_section || ""}`),
);
console.log("stored", products.length, "optical-ish", optical.length);
console.log(
  "delivery sample",
  products.slice(0, 5).map((p) => ({
    art: p.metadata.articul,
    td: p.metadata.timeDelivery,
    price: p.price,
    vis: p.visible,
    st: p.metadata.import_status,
  })),
);
console.log("sections used", [...new Set(products.map((p) => `${p.section_id}:${p.section_name}`))]);

// Enrich a couple of known articuls if present
const enrichTargets = products
  .filter((p) =>
    ["ЛЮ-КСС-5e.4.10ВН.39Б3", "ЛЮ-ШКС-5e.10Н.25"].includes(p.metadata?.articul || ""),
  )
  .map((p) => p.id);

if (enrichTargets.length) {
  const { readUrlMap, writeUrlMap, scrapeLanUnionProductPage } = await import(
    "../lib/lan-union/enrich"
  );
  const map = readUrlMap();
  map["ЛЮ-КСС-5E.4.10ВН.39Б3"] =
    "https://lan-union.ru/catalog/3653-kabel-suprim-u-utp-4-pary-kat-5e-klass-d-100-mgts-awg-24-vnutrennij-lszh-ng-a-hf-belyj-korobka-305-m";
  map["ЛЮ-ШКС-5E.10Н.25"] =
    "https://lan-union.ru/catalog/mednye-shnury-kommutatsionnye/1200-shnur-kommutatsionnyj-patch-kord-u-utp-kat-5e-lszh-ng-a-hf-tsvet-sinij-1-0-m";
  writeUrlMap(map);

  // Lightweight scrape check (description) without blocking on image downloads.
  for (const url of Object.values(map).slice(0, 2)) {
    const scraped = await scrapeLanUnionProductPage(url);
    console.log("scrape", {
      url,
      articul: scraped?.articul,
      desc: (scraped?.description || "").slice(0, 100),
      imgs: scraped?.imageUrls?.slice(0, 2),
      chars: scraped?.chars?.[0]?.items?.length || 0,
    });
  }

  const enrich = await enrichLanUnionProducts({
    onlyMissing: true,
    limit: Math.min(2, enrichTargets.length),
    productIds: enrichTargets.slice(0, 2),
    rebuildUrlMap: false,
  });
  console.log("enrich", enrich);
  products = readLanUnionProducts();
  for (const id of enrichTargets.slice(0, 2)) {
    const p = products.find((x) => x.id === id);
    console.log("enriched", {
      art: p?.metadata?.articul,
      desc: (p?.metadata?.description || "").slice(0, 120),
      pics: p?.metadata?.pictures?.slice(0, 3),
      url: p?.metadata?.url,
      section: `${p?.section_id}:${p?.section_name}`,
      td: p?.metadata?.timeDelivery,
    });
  }

  const pub = publishLanUnionProducts({ ids: enrichTargets.slice(0, 2) });
  console.log("published", pub);
} else {
  console.log("enrich targets not found in applied set");
}
