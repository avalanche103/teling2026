/**
 * Strip parent-instrument description/photos/chars from KIWI ZIP SKUs.
 * Keeps content only when the product URL is clearly a spare/accessory page.
 * Usage: npx --yes tsx scripts/concept-clean-kiwi-spares.mts
 */
import { existsSync, readdirSync, unlinkSync } from "fs";
import path from "path";
import { isKiwiInstrumentSpare } from "../lib/concept/section-hints";
import { PUBLIC_IMAGES_DIR } from "../lib/concept/paths";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

function isSpareOwnPage(url: string, articul: string): boolean {
  const u = String(url || "").toLowerCase();
  if (!u) return false;
  if (/adapter|adapte|batter|аккумул|сумк|_bag|chekhol|запчаст|pouch|battery/i.test(u)) {
    return true;
  }
  const compactArt = String(articul || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .toLowerCase();
  const compactUrl = u.replace(/[^a-z0-9]/g, "");
  return compactArt.length >= 10 && compactUrl.includes(compactArt);
}

function isParentInstrumentUrl(url: string, articul: string, name: string): boolean {
  if (!isKiwiInstrumentSpare(articul, name)) return false;
  if (isSpareOwnPage(url, articul)) return false;
  const u = String(url || "").toLowerCase();
  return /reflektometr|tester|svarochn|adsl|vdsl|izmeritel|opticheskiy_tester|universalnyy|opticheskiy_svarochn|patchkord|analizator|multimetr/i.test(
    u,
  );
}

function deleteLocalImages(sku: string): number {
  if (!existsSync(PUBLIC_IMAGES_DIR)) return 0;
  const prefix = `${sku}_`;
  let n = 0;
  for (const name of readdirSync(PUBLIC_IMAGES_DIR)) {
    if (!name.startsWith(prefix)) continue;
    try {
      unlinkSync(path.join(PUBLIC_IMAGES_DIR, name));
      n += 1;
    } catch {
      /* ignore */
    }
  }
  return n;
}

const products = readConceptProducts();
const cleaned: Array<{ sku: string; art: string; reason: string }> = [];
let deletedFiles = 0;
let keptOwnPage = 0;

for (const p of products) {
  const vendor = String(p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "KIWI") continue;
  const art = String(p.metadata?.articul || "");
  const name = String(p.name || "");
  if (!isKiwiInstrumentSpare(art, name)) continue;

  const url = String(p.metadata?.url || "");
  if (url && isSpareOwnPage(url, art) && !isParentInstrumentUrl(url, art, name)) {
    keptOwnPage += 1;
    continue;
  }

  const reason = !url
    ? "no-url"
    : isParentInstrumentUrl(url, art, name)
      ? "parent-url"
      : "non-spare-url";

  deletedFiles += deleteLocalImages(p.sku);
  const label = name.trim() || art || p.sku;
  p.metadata = {
    ...p.metadata,
    url: "",
    description: `<p>${label}</p>`,
    pictures: [],
    chars: [],
  };
  cleaned.push({ sku: p.sku, art, reason });
}

writeConceptProducts(products);
console.log(
  JSON.stringify(
    {
      cleaned: cleaned.length,
      keptOwnPage,
      deletedFiles,
      sample: cleaned,
    },
    null,
    2,
  ),
);
