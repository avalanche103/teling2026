/**
 * Fix MAX-940/945 SKUs that inherited the same SSD banner + generic series blurb.
 * Usage: npx --yes tsx scripts/concept-fix-max94x.mts
 */
import * as cheerio from "cheerio";
import {
  enrichFromExfoCom,
  ensureExfoComUrlIndex,
  productNeedsExfoComPhotos,
} from "../lib/concept/exfo-com-images";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const EXFORUS_DESC_URL =
  "https://exforus.ru/product/polevoe-oborudovanie/opticheskie-testery/exfo-opticheskiy-tester-max-940-max-945-telco-olts/";

async function fetchExforusDescription(): Promise<string> {
  const res = await fetch(EXFORUS_DESC_URL, {
    headers: { "user-agent": "Mozilla/5.0", "accept-language": "ru" },
  });
  const html = await res.text();
  const $ = cheerio.load(html);
  const chunk =
    $("#desc").html() ||
    $(".catalog-detail__previewtext").html() ||
    $(".ordered-block").first().html() ||
    "";
  return cheerio
    .load(`<div>${chunk}</div>`)("div")
    .html()
    ?.replace(/\s+/g, " ")
    .trim() || "";
}

function buildDescription(name: string, articul: string, baseHtml: string): string {
  const wavelength =
    name.match(/\(([^)]*nm[^)]*)\)/i)?.[1]?.trim() ||
    name.match(/(\d{3,4}\s*\/\s*\d{3,4}(?:\s*\/\s*\d{3,4})*\s*nm)/i)?.[1] ||
    "";
  const detector = /ingaas/i.test(name) ? "детектор InGaAs" : "";
  const bits = [wavelength, detector].filter(Boolean).join(", ");
  const lead = bits
    ? `<p><strong>${name}</strong> — конфигурация <strong>${articul}</strong> (${bits}).</p>`
    : `<p><strong>${name}</strong> — конфигурация <strong>${articul}</strong>.</p>`;
  return `${lead}\n${baseHtml}`.trim();
}

const urls = await ensureExfoComUrlIndex(false);
const baseDesc = await fetchExforusDescription();
if (!baseDesc) throw new Error("failed to load exforus MAX-940/945 description");

const products = readConceptProducts();
const targets = products.filter((p) => {
  if ((p.vendor || "").toUpperCase() !== "EXFO") return false;
  const art = p.metadata?.articul || "";
  return /^MAX-94/i.test(art) || /MAX-94[05]/i.test(p.name || "");
});

console.log("targets", targets.map((p) => `${p.sku} ${p.metadata?.articul}`));

let fixed = 0;
for (const p of targets) {
  const needsPhotos = await productNeedsExfoComPhotos(p.sku, p.metadata?.pictures);
  const genericDesc = /Серия оптических тестеров MAX|MAX-940\/945 позволяет/i.test(
    p.metadata?.description || "",
  );
  const thinGallery = (p.metadata?.pictures?.length || 0) < 2;

  if (needsPhotos || thinGallery) {
    const result = await enrichFromExfoCom({
      sku: p.sku,
      articul: p.metadata?.articul || "",
      name: p.name,
      urls,
    });
    if (result.ok) {
      p.metadata.pictures = result.pictures;
      p.metadata.exfo_en_url = result.pageUrl;
      console.log("photos", p.sku, result.pictures.length, result.pageUrl);
    } else {
      console.log("photos-fail", p.sku, result.error, result.pageUrl || "");
    }
  }

  if (genericDesc || !p.metadata?.description?.trim()) {
    p.metadata.description = buildDescription(
      p.name,
      p.metadata?.articul || "",
      baseDesc,
    );
    console.log("desc", p.sku, "updated");
  }

  // Prefer RU shop URL over SSD listing when still on ssd.ru.
  if (/ssd\.ru/i.test(p.metadata?.url || "")) {
    p.metadata.url = EXFORUS_DESC_URL;
  }

  fixed += 1;
  await new Promise((r) => setTimeout(r, 250));
}

writeConceptProducts(products);
console.log(JSON.stringify({ fixed, withDesc: Boolean(baseDesc) }, null, 2));
