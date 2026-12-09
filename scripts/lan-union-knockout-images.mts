/**
 * Bring Lan Union packshots to site standard:
 * - rename 930000-*_luN.* → 930000-*_N.*
 * - white/black studio bg → transparent webp (processMicroinformPackshot)
 * - rewrite metadata.pictures to /images/sku_N.webp
 *
 * Usage: npx --yes tsx scripts/lan-union-knockout-images.mts
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
} from "fs";
import path from "path";
import { processMicroinformPackshot } from "../lib/microinform/knockout-bg";
import { PUBLIC_IMAGES_DIR } from "../lib/lan-union/paths";
import {
  readLanUnionProducts,
  writeLanUnionProducts,
} from "../lib/lan-union/store";

const OPAQUE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function renameLuToStandard(dir: string): number {
  let renamed = 0;
  for (const name of readdirSync(dir)) {
    const m = name.match(/^(930000-\d+)_lu(\d+)(\.[^.]+)$/i);
    if (!m) continue;
    const target = `${m[1]}_${m[2]}${m[3]}`;
    const from = path.join(dir, name);
    const to = path.join(dir, target);
    try {
      if (existsSync(to)) unlinkSync(from);
      else {
        renameSync(from, to);
        renamed += 1;
      }
    } catch {
      /* ignore lock issues */
    }
  }
  return renamed;
}

async function main() {
  if (!existsSync(PUBLIC_IMAGES_DIR)) {
    console.log(JSON.stringify({ error: "no-images-dir" }));
    return;
  }

  const renamed = renameLuToStandard(PUBLIC_IMAGES_DIR);

  const files = readdirSync(PUBLIC_IMAGES_DIR).filter((name) => {
    if (!/^930000-/.test(name)) return false;
    if (/_tmp\d|\.knockout\.tmp|\.raw\.bin|_lu/i.test(name)) return false;
    return OPAQUE_EXT.has(path.extname(name).toLowerCase());
  });

  const byStem = new Map<string, string[]>();
  for (const name of files) {
    const stem = name.replace(/\.[^.]+$/, "");
    // Only gallery slots sku_1 … sku_8
    if (!/_\d+$/.test(stem)) continue;
    const list = byStem.get(stem) || [];
    list.push(name);
    byStem.set(stem, list);
  }

  let processed = 0;
  let failed = 0;
  let skippedTransparent = 0;
  const localBySku = new Map<string, string[]>();

  for (const [stem, names] of byStem) {
    const prefer =
      names.find((n) => /\.(jpe?g|png)$/i.test(n)) ||
      names.find((n) => /\.webp$/i.test(n));
    if (!prefer) continue;

    const src = path.join(PUBLIC_IMAGES_DIR, prefer);

    // Skip webp that already has transparent corners (already knocked out).
    if (/\.webp$/i.test(prefer)) {
      try {
        const sharp = (await import("sharp")).default;
        const { data, info } = await sharp(readFileSync(src))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const w = info.width;
        const h = info.height;
        const corners = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        const transparentCorners = corners.filter((o) => (data[o + 3] ?? 255) < 16).length;
        if (transparentCorners >= 3) {
          skippedTransparent += 1;
          const m = stem.match(/^(930000-\d+)_(\d+)$/);
          if (m) {
            const sku = m[1]!;
            const seq = Number(m[2]);
            const list = localBySku.get(sku) || [];
            list[seq - 1] = `/images/${encodeURIComponent(path.basename(src))}`;
            localBySku.set(sku, list);
          }
          continue;
        }
      } catch {
        /* fall through to reprocess */
      }
    }

    try {
      const webpPath = await processMicroinformPackshot(src);
      processed += 1;

      for (const name of names) {
        const full = path.join(PUBLIC_IMAGES_DIR, name);
        if (path.resolve(full) === path.resolve(webpPath)) continue;
        try {
          unlinkSync(full);
        } catch {
          /* ignore */
        }
      }

      const m = stem.match(/^(930000-\d+)_(\d+)$/);
      if (m) {
        const sku = m[1]!;
        const seq = Number(m[2]);
        const list = localBySku.get(sku) || [];
        list[seq - 1] = `/images/${encodeURIComponent(path.basename(webpPath))}`;
        localBySku.set(sku, list);
      }
    } catch (error) {
      failed += 1;
      console.error(stem, error instanceof Error ? error.message : error);
    }
  }

  // Also pick up any remaining _lu webp that rename missed.
  for (const name of readdirSync(PUBLIC_IMAGES_DIR)) {
    const m = name.match(/^(930000-\d+)_lu(\d+)\.webp$/i);
    if (!m) continue;
    const sku = m[1]!;
    const seq = Number(m[2]);
    const list = localBySku.get(sku) || [];
    if (!list[seq - 1]) {
      list[seq - 1] = `/images/${encodeURIComponent(name)}`;
      localBySku.set(sku, list);
    }
  }

  const products = readLanUnionProducts();
  let productsUpdated = 0;
  for (const product of products) {
    const locals = (localBySku.get(product.sku) || []).filter(Boolean);
    if (!locals.length) continue;
    product.metadata.pictures = locals;
    productsUpdated += 1;
  }
  writeLanUnionProducts(products);

  // Bust in-memory catalog cache if the script is imported from a long-lived process — N/A for CLI.
  console.log(
    JSON.stringify(
      {
        renamed,
        processed,
        skippedTransparent,
        failed,
        productsUpdated,
        stems: byStem.size,
        skusWithImages: localBySku.size,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
