import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";

const SNAPSHOT_FILE = path.join(
  process.cwd(),
  "data",
  "section-popular-images.json",
);

export type SectionPopularImageEntry = {
  url: string;
  sku: string;
  views: number;
  productId: number;
  name: string;
};

export type SectionPopularImagesSnapshot = {
  updatedAt: string;
  bySectionId: Record<string, SectionPopularImageEntry>;
};

export function getSectionPopularImagesSnapshotPath(): string {
  return SNAPSHOT_FILE;
}

export function loadSectionPopularImagesSnapshot(): SectionPopularImagesSnapshot | null {
  try {
    if (!existsSync(SNAPSHOT_FILE)) return null;
    const raw = readFileSync(SNAPSHOT_FILE, "utf-8").trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    const bySectionId = obj.bySectionId;
    if (!bySectionId || typeof bySectionId !== "object" || Array.isArray(bySectionId)) {
      return null;
    }

    const next: Record<string, SectionPopularImageEntry> = {};
    for (const [key, value] of Object.entries(
      bySectionId as Record<string, unknown>,
    )) {
      if (!/^\d+$/.test(key)) continue;
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const entry = value as Record<string, unknown>;
      const url = typeof entry.url === "string" ? entry.url.trim() : "";
      if (!url) continue;
      const sku = typeof entry.sku === "string" ? entry.sku.trim() : "";
      const views =
        typeof entry.views === "number"
          ? Math.floor(entry.views)
          : Number(entry.views);
      const productId =
        typeof entry.productId === "number"
          ? Math.floor(entry.productId)
          : Number(entry.productId);
      const name = typeof entry.name === "string" ? entry.name : "";
      if (!Number.isFinite(views) || views < 0) continue;
      if (!Number.isFinite(productId)) continue;
      next[key] = {
        url,
        sku,
        views,
        productId,
        name,
      };
    }

    const updatedAt =
      typeof obj.updatedAt === "string" && obj.updatedAt.trim()
        ? obj.updatedAt.trim()
        : new Date(0).toISOString();

    return { updatedAt, bySectionId: next };
  } catch {
    return null;
  }
}

export function writeSectionPopularImagesSnapshot(
  entries: Map<number, SectionPopularImageEntry>,
): SectionPopularImagesSnapshot {
  const bySectionId: Record<string, SectionPopularImageEntry> = {};
  for (const [sectionId, entry] of entries) {
    bySectionId[String(sectionId)] = entry;
  }
  const snapshot: SectionPopularImagesSnapshot = {
    updatedAt: new Date().toISOString(),
    bySectionId,
  };
  const dir = path.dirname(SNAPSHOT_FILE);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot), "utf-8");
  return snapshot;
}
