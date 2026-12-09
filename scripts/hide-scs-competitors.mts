/**
 * Mark non-Lan-Union / non-TELING products in SCS copper sections as visible:false
 * in data/products.json (SSD feed). Site also filters via scs-section-policy.
 */
import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { isAllowedInScsCopperSection, SCS_COPPER_SECTION_IDS } from "../lib/scs-section-policy";

const productsPath = path.join(process.cwd(), "data", "products.json");
const raw = readFileSync(productsPath, "utf8");
if (raw.startsWith("version https://git-lfs.github.com/spec/v1")) {
  throw new Error("products.json is a git-lfs pointer — pull the real file first");
}

const products = JSON.parse(raw) as Array<{
  id: number;
  section_id: number;
  vendor?: string;
  visible?: boolean;
  metadata?: { brand?: string };
  supplier?: string;
}>;

let hidden = 0;
let already = 0;
let kept = 0;

for (const p of products) {
  if (!SCS_COPPER_SECTION_IDS.has(p.section_id)) continue;
  const allowed = isAllowedInScsCopperSection({
    sectionId: p.section_id,
    vendor: p.vendor,
    brand: p.metadata?.brand,
    supplier: p.supplier || "ssd",
  });
  if (allowed) {
    kept += 1;
    continue;
  }
  if (p.visible === false) {
    already += 1;
    continue;
  }
  p.visible = false;
  hidden += 1;
}

writeFileSync(productsPath, JSON.stringify(products, null, 2), "utf8");
console.log({ hidden, alreadyHidden: already, keptAllowed: kept });
