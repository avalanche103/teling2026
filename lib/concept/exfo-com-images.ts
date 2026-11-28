import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
  createWriteStream,
  statSync,
} from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { downloadFileViaCurl } from "@/lib/microinform/http-fetch";
import { processMicroinformPackshot } from "@/lib/microinform/knockout-bg";
import { CONCEPT_DIR, PUBLIC_IMAGES_DIR } from "./paths";

const EXFO_COM_HOST = "https://www.exfo.com";
const URL_CACHE_PATH = path.join(CONCEPT_DIR, "exfo-com-product-urls.json");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

type UrlCache = { fetchedAt: string; urls: string[] };

function ensureDir(): void {
  if (!existsSync(CONCEPT_DIR)) mkdirSync(CONCEPT_DIR, { recursive: true });
  if (!existsSync(PUBLIC_IMAGES_DIR)) mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
}

export function modelSlugCandidates(articul: string, name = ""): string[] {
  const blob = `${articul} ${name}`;
  const found = [
    ...blob.matchAll(
      /\b((?:FTBX?|MAX(?:Tester)?|FIP|FOT|FPM|PPM|FLS|FVA|LFD|PX-?1|OX1|FTB(?:\s*Lite)?)[-\s]?[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
    ),
  ].map((m) => m[1]);
  const out = new Set<string>();
  const add = (value: string) => {
    const v = value
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/_/g, "-")
      .replace(/-+/g, "-")
      .replace(/^exfo-/, "");
    if (v) out.add(v);
  };

  for (const raw of [articul, ...found]) {
    if (!raw) continue;
    add(raw);
    add(raw.replace(/^EXFO-/i, ""));
    const compact = raw.replace(/\s+/g, "");
    add(compact);

    const max = compact.match(/^MAX(?:TESTER)?-?(\d{3}[A-Z]?)/i);
    if (max?.[1]) {
      add(`maxtester-${max[1]}`);
      add(`max-${max[1]}`);
      // MAX-940/945 share the same handheld body — prefer live Telco/certifier pages.
      if (/^94[05]/i.test(max[1])) {
        add("maxtester-945-telco-olts");
        add("maxtester-945-fiber-certifier-olts");
        add("maxtester-940");
      }
    }
    const fip = compact.match(/^FIP-?(\d{3}B?)/i);
    if (fip) {
      add("fip-400b-wireless");
      add("fip-400b-usb");
    }
    const lite = compact.match(/^FTB(?:-|\s*)?LITE-?(\d{3}[A-Z]?)/i);
    if (lite?.[1]) add(`ftb-lite-${lite[1]}`);
    const ltb = compact.match(/LTB-?(\d+)/i);
    if (ltb?.[1]) add(`ltb-${ltb[1]}`);
    const fls = compact.match(/^FLS-?(\d+)/i);
    if (fls?.[1]) add(`fls-${fls[1]}`);
    const ppm = compact.match(/^PPM-?(\d+[A-Z]?)/i);
    if (ppm?.[1]) {
      add(`ppm-${ppm[1]}`.toLowerCase());
      add(`ppm-${ppm[1].replace(/c$/i, "d")}`.toLowerCase());
    }
    if (/^PPM1$/i.test(compact)) {
      add("ppm1");
      add("ppm-1");
    }
    const axs = compact.match(/^AXS-?(\d+)/i);
    if (axs?.[1]) {
      add(`axs-${axs[1]}`);
      add(`axs-${axs[1]}-compact-otdr`);
    }
    if (/^PXM/i.test(compact) || /PXM.?LXM/i.test(blob)) {
      add("pxm-lxm");
      add("pxm");
    }
    if (/^LXM/i.test(compact)) add("lxm");
    if (/FTB-?DUO/i.test(compact) || /ftb\s*duo/i.test(name)) {
      add("ftb-duo");
      add("ftbduo");
    }
    const fipN = compact.match(/^FIP-?(\d{3}B?)/i);
    if (fipN?.[1]) {
      add(`fip-${fipN[1]}`.toLowerCase());
      if (/^500$/i.test(fipN[1])) add("fip-500");
      if (/^210$/i.test(fipN[1])) {
        add("fip-200-210");
        add("fip-210");
      }
    }
    const ftbx = compact.match(/^FTBX-?(\d+[A-Z0-9]*)/i);
    if (ftbx?.[1]) add(`ftbx-${ftbx[1]}`.toLowerCase());
    if (/osics/i.test(compact) || /osics/i.test(name)) {
      add("osics-multifunction-test-platform");
      add("osics");
    }
    if (/^OX1/i.test(compact)) add("optical-xplorer");
    if (/^PX-?1/i.test(compact)) {
      add("px1");
      add("px-1");
    }
  }
  return [...out];
}

export async function ensureExfoComUrlIndex(force = false): Promise<string[]> {
  ensureDir();
  if (!force && existsSync(URL_CACHE_PATH)) {
    try {
      const cache = JSON.parse(readFileSync(URL_CACHE_PATH, "utf-8")) as UrlCache;
      if (cache.urls?.length) return cache.urls;
    } catch {
      /* refresh */
    }
  }
  const res = await fetch(`${EXFO_COM_HOST}/sitemap.xml`, {
    headers: { "user-agent": UA, accept: "application/xml,text/xml,*/*" },
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) throw new Error(`exfo.com sitemap HTTP ${res.status}`);
  const xml = await res.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)]
    .map((m) => m[1].trim())
    .filter((u) => /\/en\/products\//i.test(u));
  const cache: UrlCache = { fetchedAt: new Date().toISOString(), urls: urls.sort() };
  writeFileSync(URL_CACHE_PATH, JSON.stringify(cache, null, 2), "utf-8");
  return urls;
}

export function resolveExfoComProductUrl(
  articul: string,
  name: string,
  urls: string[],
): string {
  const cands = modelSlugCandidates(articul, name);
  if (!cands.length) return "";
  let best = { url: "", score: -1 };
  for (const url of urls) {
    const slug = (url.split("/").filter(Boolean).pop() || "").toLowerCase();
    if (!slug) continue;
    const disc = /discontinued/i.test(url) ? -20 : 0;
    for (const c of cands) {
      const needle = c.toLowerCase();
      let score = disc;
      if (slug === needle) score += 100 + needle.length;
      else if (slug.startsWith(`${needle}-`) || slug.startsWith(needle)) {
        score += 70 + needle.length;
      } else if (slug.includes(needle) && needle.length >= 5) {
        score += 35 + needle.length;
      } else continue;
      // Prefer exact product family pages over series hubs.
      if (/series|line|overview/i.test(slug)) score -= 15;
      if (score > best.score) best = { url, score };
    }
  }
  return best.score >= 35 ? best.url : "";
}

function collectExfoComImages(html: string, pageUrl: string): string[] {
  const scored = new Map<string, number>();
  const push = (raw?: string | null) => {
    if (!raw) return;
    const cleaned = raw.replace(/&amp;/g, "&").split("?")[0];
    if (!/\.(jpe?g|png|webp)$/i.test(cleaned)) return;
    if (/logo|icon|footer|bg-shape|exchange_logo|snippet|screenshot|smarter-network/i.test(cleaned)) {
      return;
    }
    if (!/contentassets|globalassets/i.test(cleaned)) return;
    try {
      const abs = new URL(cleaned, pageUrl).toString();
      let score = 1;
      // Packshot / device-first signals (do NOT boost bare "hero" — often lifestyle).
      if (/mainimage|thumbnailimage|module_front|_front_|packshot|product[-_]?shot/i.test(abs)) {
        score += 8;
      }
      if (/pack(?!age)|studio|cutout|knockout|isolated|on[-_]?black|on[-_]?white/i.test(abs)) {
        score += 4;
      }
      if (/2000x1652/i.test(abs)) score += 2;
      // Prefer full-device / UI shots over port/connector detail crops.
      if (/maxtester.*(?:front|ui|screen)|_front_|device-front|packshot/i.test(abs)) score += 4;
      if (/iolm(?!.*top)/i.test(abs) && !/connector|swap-out|ports?/i.test(abs)) score += 3;
      if (/connector_2-views|swap-out|ports?-?top|top[-_]ports?|close-?up/i.test(abs)) score -= 4;
      if (/adapter|keep[-_]?clean|warning/i.test(abs)) score -= 3;
      // Lifestyle / people / soft cases must never win the main slot.
      if (
        /lifestyle|technician|field[-_]?tech|in[-_]?use|holster|pouch|belt|wearing|worker|hands?|person|people|man_|woman_|guy|portrait/i.test(
          abs,
        )
      ) {
        score -= 30;
      }
      if (/soft[-_]?case|carrying[-_]?case|bag|kit[-_]?case|nylon|zipper/i.test(abs)) {
        score -= 18;
      }
      if (/hero/i.test(abs) && !/product|device|module|pack|mainimage|thumbnail/i.test(abs)) {
        score -= 10;
      }
      const prev = scored.get(abs) || 0;
      if (score > prev) scored.set(abs, score);
    } catch {
      /* skip */
    }
  };

  for (const m of html.matchAll(
    /(?:src|data-src|content)=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/gi,
  )) {
    push(m[1]);
  }
  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([u]) => u)
    .slice(0, 8);
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "text/html" },
    signal: AbortSignal.timeout(60000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function downloadToFile(url: string, destPath: string): Promise<boolean> {
  try {
    if (existsSync(destPath)) unlinkSync(destPath);
  } catch {
    /* ignore */
  }
  if (downloadFileViaCurl(url, destPath) && existsSync(destPath) && statSync(destPath).size > 2000) {
    return true;
  }
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "image/*" },
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok || !res.body) return false;
    // @ts-expect-error undici body → node stream
    await pipeline(Readable.fromWeb(res.body), createWriteStream(destPath));
    return existsSync(destPath) && statSync(destPath).size > 2000;
  } catch {
    return false;
  }
}

/** True when local image is mostly EXFO brand mark / empty knockout, not a packshot. */
/** Skin / flesh coverage — lifestyle shots with a technician's hands/arms. */
export async function isLikelyLifestylePersonImage(filePath: string): Promise<boolean> {
  if (!existsSync(filePath)) return false;
  try {
    const { skinRatio } = await analyzeProductPhoto(filePath);
    return skinRatio >= 0.045;
  } catch {
    return false;
  }
}

type PhotoAnalysis = {
  skinRatio: number;
  blueRatio: number;
  brightRatio: number;
  midGrayRatio: number;
};

async function analyzeProductPhoto(filePath: string): Promise<PhotoAnalysis> {
  const sharp = (await import("sharp")).default;
  const { data } = await sharp(filePath)
    .resize(160, 160, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let opaque = 0;
  let skin = 0;
  let blue = 0;
  let bright = 0;
  let midGray = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!;
    if (a < 40) continue;
    opaque += 1;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (
      r > 80 &&
      g > 40 &&
      b > 20 &&
      r >= g &&
      g >= b - 10 &&
      r - b > 25 &&
      max - min > 20 &&
      !(b > r + 15)
    ) {
      skin += 1;
    }
    // EXFO cyan/blue bumpers / accents
    if (r < 100 && g > 70 && g < 200 && b > 130 && b > g + 10 && b > r + 40) blue += 1;
    // Lit UI screen / light panels
    if (r > 140 && g > 140 && b > 140) bright += 1;
    // Soft nylon/fabric midtones (cases/bags) without strong chroma
    if (max - min < 28 && r > 25 && r < 120 && g > 25 && g < 120 && b > 25 && b < 120) {
      midGray += 1;
    }
  }
  const den = Math.max(1, opaque);
  return {
    skinRatio: skin / den,
    blueRatio: blue / den,
    brightRatio: bright / den,
    midGrayRatio: midGray / den,
  };
}

/**
 * Higher = better as the main catalog photo.
 * Prefer lit device packshots; demote soft cases and lifestyle/person shots.
 */
export async function scoreExfoMainPhoto(filePath: string): Promise<number> {
  if (!existsSync(filePath)) return -1000;
  try {
    const a = await analyzeProductPhoto(filePath);
    let score = 0;
    score += a.brightRatio * 40; // lit screen
    score += a.blueRatio * 25; // EXFO accents / bumpers
    score -= a.midGrayRatio * 12; // fabric case texture
    if (a.skinRatio >= 0.045) score -= 100;
    // Soft case: lots of fabric, little lit UI
    if (a.midGrayRatio > 0.22 && a.brightRatio < 0.06) score -= 35;
    return score;
  } catch {
    return -1000;
  }
}

export async function isLikelyExfoLogoImage(filePath: string): Promise<boolean> {
  if (!existsSync(filePath)) return true;
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(filePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const total = info.width * info.height;
    let opaque = 0;
    let blueish = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]!;
      if (a < 40) continue;
      opaque += 1;
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      // EXFO blue ≈ #006AAA
      if (r < 90 && g > 50 && g < 170 && b > 120 && b > g + 20 && b > r + 40) blueish += 1;
    }
    if (opaque < 800) return true;
    const coverage = opaque / total;
    const blueRatio = blueish / opaque;
    if (coverage < 0.32 && blueRatio > 0.22) return true;
    if (coverage < 0.5 && blueRatio > 0.4) return true;
    if (info.width / Math.max(1, info.height) >= 1.6 && coverage < 0.28) return true;
    // SSD/marketing banners (e.g. 968×504 hero strips), not square packshots.
    if (
      info.width >= 700 &&
      info.height > 0 &&
      info.width / info.height >= 1.7 &&
      info.height <= 560
    ) {
      return true;
    }
    if (statSync(filePath).size < 12000 && blueRatio > 0.15) return true;
    return false;
  } catch {
    return true;
  }
}

export async function productNeedsExfoComPhotos(
  sku: string,
  pictures: string[] | undefined,
): Promise<boolean> {
  const locals = (pictures || []).filter((p) => String(p).startsWith("/images/"));
  if (!locals.length) return true;
  const first = locals[0]!.replace(/^\/images\//, "");
  const abs = path.join(PUBLIC_IMAGES_DIR, decodeURIComponent(first));
  if (!existsSync(abs)) return true;
  if (await isLikelyExfoLogoImage(abs)) return true;
  // Main slot must not be a lifestyle/person shot.
  if (await isLikelyLifestylePersonImage(abs)) return true;
  return false;
}

export async function enrichFromExfoCom(params: {
  sku: string;
  articul: string;
  name: string;
  urls?: string[];
  /** Prefer an already-known product page (e.g. metadata.exfo_en_url). */
  preferredPageUrl?: string;
}): Promise<{ ok: boolean; pictures: string[]; pageUrl?: string; error?: string }> {
  ensureDir();
  const urls = params.urls || (await ensureExfoComUrlIndex(false));
  const preferred = String(params.preferredPageUrl || "").trim();
  const pageUrl =
    (preferred && /exfo\.com/i.test(preferred) ? preferred : "") ||
    resolveExfoComProductUrl(params.articul, params.name, urls);
  if (!pageUrl) {
    return { ok: false, pictures: [], error: "no-exfo-com-url" };
  }

  let html = "";
  try {
    html = await fetchHtml(pageUrl);
  } catch (error) {
    return {
      ok: false,
      pictures: [],
      pageUrl,
      error: error instanceof Error ? error.message : "fetch-failed",
    };
  }

  const imageUrls = collectExfoComImages(html, pageUrl);
  if (!imageUrls.length) {
    return { ok: false, pictures: [], pageUrl, error: "no-images-on-page" };
  }

  const skuSafe = params.sku.replace(/[^a-zA-Z0-9_-]/g, "_");

  // Clear previous gallery first so stale logo `.webp` cannot win over new `.jpg`.
  for (const f of readdirSync(PUBLIC_IMAGES_DIR)) {
    if (!f.startsWith(`${skuSafe}_`)) continue;
    try {
      unlinkSync(path.join(PUBLIC_IMAGES_DIR, f));
    } catch {
      /* ignore */
    }
  }

  const candidates: Array<{ buf: Buffer; mainScore: number }> = [];
  const seenHashes = new Set<string>();
  const { createHash } = await import("crypto");

  for (let i = 0; i < imageUrls.length; i++) {
    const tmp = path.join(PUBLIC_IMAGES_DIR, `${skuSafe}_exfo${i + 1}.jpg`);
    const ok = await downloadToFile(imageUrls[i]!, tmp);
    if (!ok) continue;
    try {
      const sharp = (await import("sharp")).default;
      const meta = await sharp(tmp).metadata();
      const w = meta.width || 0;
      const h = meta.height || 0;
      if (w < 300 || h < 300) {
        unlinkSync(tmp);
        continue;
      }
      // Skip leftover logos accidentally collected.
      if (await isLikelyExfoLogoImage(tmp)) {
        unlinkSync(tmp);
        continue;
      }
      const buf = readFileSync(tmp);
      const hash = createHash("sha1").update(buf).digest("hex");
      if (seenHashes.has(hash)) {
        unlinkSync(tmp);
        continue;
      }
      seenHashes.add(hash);
      const mainScore = await scoreExfoMainPhoto(tmp);
      candidates.push({ buf, mainScore });
      try {
        unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    } catch {
      try {
        unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    }
    if (candidates.length >= 6) break;
  }

  // Best packshot first; soft cases / lifestyle stay later in the gallery.
  candidates.sort((a, b) => b.mainScore - a.mainScore);

  const written: string[] = [];
  for (const cand of candidates.slice(0, 5)) {
    const finalName = `${skuSafe}_${written.length + 1}.jpg`;
    const finalPath = path.join(PUBLIC_IMAGES_DIR, finalName);
    writeFileSync(finalPath, cand.buf);
    let publicName = finalName;
    try {
      const webpPath = await processMicroinformPackshot(finalPath);
      publicName = path.basename(webpPath);
    } catch {
      /* keep jpeg */
    }
    written.push(`/images/${publicName}`);
  }

  if (!written.length) {
    return { ok: false, pictures: [], pageUrl, error: "download-failed" };
  }

  return { ok: true, pictures: written, pageUrl };
}
