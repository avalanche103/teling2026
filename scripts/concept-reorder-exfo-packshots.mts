/**
 * Write packshot-first galleries as sku_pN (preferred by getLocalImageUrls).
 * Usage: npx --yes tsx scripts/concept-reorder-exfo-packshots.mts [sku]
 */
import { existsSync, readdirSync, unlinkSync, writeFileSync, readFileSync } from "fs";
import path from "path";
import {
  isLikelyLifestylePersonImage,
  scoreExfoMainPhoto,
} from "../lib/concept/exfo-com-images";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const onlySku = process.argv[2] && !process.argv[2].startsWith("-") ? process.argv[2] : "";
const imagesDir = path.join(process.cwd(), "public", "images");
const products = readConceptProducts();
let fixed = 0;
let checked = 0;
let alreadyOk = 0;

function listBatch(skuSafe: string, tryPrefix: string): string[] {
  const batch: string[] = [];
  for (let i = 1; i <= 8; i++) {
    let hit = "";
    for (const ext of [".webp", ".jpg", ".jpeg", ".png"]) {
      const name = `${tryPrefix}${i}${ext}`;
      if (tryPrefix.endsWith("_") && /_(g|p)\d+\./.test(name)) continue;
      if (existsSync(path.join(imagesDir, name))) {
        hit = name;
        break;
      }
    }
    if (!hit) {
      if (batch.length > 0) break;
      continue;
    }
    batch.push(hit);
  }
  return batch;
}

for (const p of products) {
  const vendor = (p.vendor || p.metadata?.brand || "").toUpperCase();
  if (vendor !== "EXFO") continue;
  if (onlySku && p.sku !== onlySku) continue;

  const skuSafe = p.sku.replace(/[^a-zA-Z0-9_-]/g, "_");
  // Source from legacy `_` first so we can re-rank original downloads.
  let files = listBatch(skuSafe, `${skuSafe}_`);
  if (files.length < 2) files = listBatch(skuSafe, `${skuSafe}_g`);
  if (files.length < 2) files = listBatch(skuSafe, `${skuSafe}_p`);
  if (files.length < 2) continue;
  checked += 1;

  const scored = [];
  for (const f of files) {
    const abs = path.join(imagesDir, f);
    scored.push({
      f,
      score: await scoreExfoMainPhoto(abs),
      lifestyle: await isLikelyLifestylePersonImage(abs),
    });
  }
  scored.sort((a, b) => b.score - a.score);

  const outPrefix = `${skuSafe}_p`;
  let p1Score = -9999;
  for (const ext of [".webp", ".jpg"]) {
    const abs = path.join(imagesDir, `${outPrefix}1${ext}`);
    if (existsSync(abs)) p1Score = await scoreExfoMainPhoto(abs);
  }
  if (p1Score + 4 >= scored[0]!.score && !(await isLikelyLifestylePersonImage(path.join(imagesDir, `${outPrefix}1.webp`)).catch?.(() => false))) {
    // keep if p1 already good
    if (existsSync(path.join(imagesDir, `${outPrefix}1.webp`)) || existsSync(path.join(imagesDir, `${outPrefix}1.jpg`))) {
      alreadyOk += 1;
      continue;
    }
  }

  const buffers = scored.map((o) => ({
    buf: readFileSync(path.join(imagesDir, o.f)),
    ext: path.extname(o.f),
  }));

  for (const f of readdirSync(imagesDir)) {
    if (f.startsWith(outPrefix) && /\.(webp|jpe?g|png)$/i.test(f)) {
      try {
        unlinkSync(path.join(imagesDir, f));
      } catch {
        /* ignore */
      }
    }
  }

  const pictures = [];
  for (let i = 0; i < buffers.length; i++) {
    const finalName = `${outPrefix}${i + 1}${buffers[i]!.ext}`;
    writeFileSync(path.join(imagesDir, finalName), buffers[i]!.buf);
    pictures.push(`/images/${finalName}`);
  }

  p.metadata = p.metadata || {};
  p.metadata.pictures = pictures;
  fixed += 1;
  console.log(
    "FIXED",
    p.sku,
    p.metadata?.articul || "",
    scored[0]!.f,
    scored[0]!.score.toFixed(1),
    "->",
    pictures[0],
  );
}

writeConceptProducts(products);
console.log(JSON.stringify({ checked, fixed, alreadyOk }, null, 2));
