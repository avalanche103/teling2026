/**
 * KIWI family helpers: priced modification tables + sibling linking.
 * Unlike EXFO, priced variants stay visible — mods link to sibling SKUs.
 */
import { stripModificationsBlock } from "@/lib/product-description";
import { formatPrice, hasPrice } from "@/lib/format";
import type { ProductRaw } from "@/lib/types";

export type KiwiModRow = {
  model: string;
  description: string;
  sku: string;
  price?: number | null;
  currency?: string;
};

export function normalizeKiwiArticul(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/^KIWI[-_\s]+/i, "")
    .replace(/\s+/g, " ");
}

export function kiwiArticulKey(raw: string): string {
  return normalizeKiwiArticul(raw);
}

/** Strip kit / power / range suffixes for coarse family grouping when needed. */
export function kiwiFamilyModel(articul: string): string {
  let a = normalizeKiwiArticul(articul);
  a = a.replace(/\s+KIT\s*[12]\s*$/i, "");
  a = a.replace(/-(40|80|200|400|PC|XX|ХХ)$/i, "");
  a = a.replace(/-([12])$/i, "");
  return a;
}

export function formatKiwiDisplayName(kind: string, articul: string, detail?: string): string {
  const art = String(articul || "").replace(/^KIWI[-_\s]+/i, "KIWI-");
  const base = art.startsWith("KIWI") ? art : `KIWI-${art}`;
  const tail = detail ? ` ${detail}` : "";
  return `${kind} ${base}${tail}`.replace(/\s+/g, " ").trim();
}

export function buildKiwiModificationsHtml(rows: KiwiModRow[]): string {
  const body = rows
    .map((r) => {
      const model = String(r.model || "").replace(/\s+/g, " ").trim();
      const description = String(r.description || "").replace(/\s+/g, " ").trim();
      const sku = String(r.sku || "").trim();
      if (!model || !description || !sku) return "";
      const priceLabel = hasPrice(r.price)
        ? formatPrice(r.price, r.currency || "BYN")
        : "По запросу";
      const modelCell = `<a href="/product/${encodeURIComponent(sku)}" data-sku="${sku}">${model}</a>`;
      return `<tr><td>${modelCell}</td><td>${description}</td><td>${priceLabel}</td></tr>`;
    })
    .filter(Boolean);
  if (!body.length) return "";
  return [
    "<p><strong>Доступные модификации</strong></p>",
    "<table><thead><tr><th>Модель</th><th>Комплектация</th><th>Цена</th></tr></thead>",
    `<tbody>${body.join("")}</tbody></table>`,
  ].join("\n");
}

export function appendKiwiModifications(descriptionHtml: string, rows: KiwiModRow[]): string {
  const body = stripModificationsBlock(descriptionHtml);
  const table = buildKiwiModificationsHtml(rows);
  if (!table) return body;
  return body ? `${body}\n${table}` : table;
}

function uniqueSkus(skus: string[], except?: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const sku of skus) {
    if (!sku || sku === except || seen.has(sku)) continue;
    seen.add(sku);
    out.push(sku);
  }
  return out;
}

export function mergeKiwiSoputst(product: ProductRaw, siblingSkus: string[]): void {
  const existing = Array.isArray(product.metadata?.soputst)
    ? product.metadata.soputst.map(String)
    : [];
  product.metadata = {
    ...product.metadata,
    soputst: uniqueSkus([...existing, ...siblingSkus], product.sku),
  };
}

/** @deprecated use mergeKiwiSoputst */
function mergeSoputst(product: ProductRaw, siblingSkus: string[]): void {
  mergeKiwiSoputst(product, siblingSkus);
}

/** Explicit weld-family instrument → accessory articuls (without KIWI- prefix). */
const KIWI_WELD_ACCESSORY_MAP: Record<string, string[]> = {
  "6190": ["6195-1", "6195-2", "6190-BAG", "6202"],
  "6195": ["6195-1", "6195-2", "6190-BAG", "6202"],
  "6500": ["6195-1", "6195-2", "6190-BAG", "6202"],
  "6550": ["6550-BTR", "6550-ADC", "6240", "6240-BL"],
  "6555-1": ["6555-BTR", "6240", "6240-BL"],
  "6555-2": ["6555-BTR", "6240", "6240-BL"],
  "6231": ["6231-VFL", "6321"],
  "6240": ["6240-BL"],
  "6330": ["6321"],
};

/** Option articuls → instrument articul regex (normalized, no KIWI-). */
const KIWI_OPTION_TARGET_RE: Array<{ art: string; target: RegExp }> = [
  { art: "VFL", target: /^72\d{2}/ },
  { art: "VPM2X-XX", target: /^72\d{2}/ },
  { art: "RF", target: /^72\d{2}/ },
  { art: "LS", target: /^74\d{2}/ },
  { art: "PM", target: /^74\d{2}/ },
  { art: "FP", target: /^74\d{2}/ },
  { art: "LM", target: /^74\d{2}/ },
  { art: "423X-VFL", target: /^423/ },
  { art: "432X-VFL", target: /^432/ },
  { art: "430X-AD", target: /^430/ },
  { art: "4900-PC", target: /^4900/ },
];

function isKiwiVendor(p: ProductRaw): boolean {
  return /KIWI/i.test(String(p.vendor || p.metadata?.brand || ""));
}

function kiwiVisible(p: ProductRaw): boolean {
  return p.visible !== false;
}

/**
 * Resolve adapter series → instrument matchers.
 * e.g. 73XX-FC → ^73\d{2}; 435X-SC → ^435; 4100-125 → ^4100|^411
 */
/** Latin or Cyrillic X placeholders in KIWI series articuls (73XX, 435X, …). */
const SERIES_X = "[XxХх]";

function adapterInstrumentMatchers(art: string): RegExp[] | null {
  const a = normalizeKiwiArticul(art);
  if (/^4100-125$/i.test(a)) return [/^4100/, /^411/];
  const m = a.match(new RegExp(`^(\\d{2,4})(?:${SERIES_X}+)?-(FC|SC|LC|ST|UPC|APC)$`, "i"));
  if (!m) return null;
  const series = m[1]!.toUpperCase();
  if (series.length === 2) return [new RegExp(`^${series}\\d{2}`)];
  if (series.length === 3) return [new RegExp(`^${series}`)];
  if (series.length === 4) return [new RegExp(`^${series.slice(0, 3)}`)];
  return [new RegExp(`^${series}`)];
}

function isConnectorAdapterArt(art: string, name: string): boolean {
  const a = normalizeKiwiArticul(art);
  const blob = `${art} ${name}`.toLowerCase();
  if (/^4100-125$/i.test(a)) return true;
  if (new RegExp(`^\\d{2,4}(?:${SERIES_X}+)?-(FC|SC|LC|ST|UPC|APC)$`, "i").test(a)) {
    return true;
  }
  return /сменн\w*\s+адаптер|адаптер\s+(fc|sc|lc|st)/i.test(blob);
}

/**
 * Link ZIP / blades / electrodes / adapters / options as bidirectional soputst
 * on parent instruments. Does not clear existing soputst entries.
 */
export function applyKiwiAccessories(products: ProductRaw[]): {
  links: number;
  byKind: Record<string, number>;
} {
  const kiwi = products.filter((p) => isKiwiVendor(p) && kiwiVisible(p));
  const byArt = new Map<string, ProductRaw>();
  for (const p of kiwi) {
    byArt.set(normalizeKiwiArticul(String(p.metadata?.articul || "")), p);
  }

  let links = 0;
  const byKind: Record<string, number> = {
    weld: 0,
    adapter: 0,
    option: 0,
  };

  /** Prepend so accessories win the product-page related slice (first 8). */
  const prependSoputst = (product: ProductRaw, skus: string[]) => {
    const existing = Array.isArray(product.metadata?.soputst)
      ? product.metadata.soputst.map(String)
      : [];
    product.metadata = {
      ...product.metadata,
      soputst: uniqueSkus([...skus, ...existing], product.sku),
    };
  };

  const linkPair = (a: ProductRaw, b: ProductRaw, kind: string) => {
    if (a.sku === b.sku) return;
    const beforeA = (a.metadata?.soputst || []).length;
    const beforeB = (b.metadata?.soputst || []).length;
    prependSoputst(a, [b.sku]);
    prependSoputst(b, [a.sku]);
    const added =
      (a.metadata?.soputst || []).length -
      beforeA +
      ((b.metadata?.soputst || []).length - beforeB);
    if (added > 0) {
      links += 1;
      byKind[kind] = (byKind[kind] || 0) + 1;
    }
  };

  // 2a — weld / cleaver explicit map
  for (const [hostArt, accessoryArts] of Object.entries(KIWI_WELD_ACCESSORY_MAP)) {
    const host = byArt.get(normalizeKiwiArticul(hostArt));
    if (!host) continue;
    for (const accArt of accessoryArts) {
      const acc = byArt.get(normalizeKiwiArticul(accArt));
      if (!acc) continue;
      linkPair(host, acc, "weld");
    }
  }

  // 2b — connector adapters → instrument series
  for (const p of kiwi) {
    const art = String(p.metadata?.articul || "");
    const name = String(p.name || "");
    if (!isConnectorAdapterArt(art, name)) continue;
    const matchers = adapterInstrumentMatchers(art);
    if (!matchers?.length) continue;
    const adapterNorm = normalizeKiwiArticul(art);
    for (const inst of kiwi) {
      const instArt = normalizeKiwiArticul(String(inst.metadata?.articul || ""));
      if (instArt === adapterNorm) continue;
      if (isConnectorAdapterArt(instArt, String(inst.name || ""))) continue;
      if (!matchers.some((re) => re.test(instArt))) continue;
      // Prefer instruments (not other ZIP/options): skip pure option articuls
      if (KIWI_OPTION_TARGET_RE.some((o) => normalizeKiwiArticul(o.art) === instArt)) {
        continue;
      }
      linkPair(inst, p, "adapter");
    }
  }

  // 2c — named options → series
  for (const { art, target } of KIWI_OPTION_TARGET_RE) {
    const opt = byArt.get(normalizeKiwiArticul(art));
    if (!opt) continue;
    for (const inst of kiwi) {
      const instArt = normalizeKiwiArticul(String(inst.metadata?.articul || ""));
      if (instArt === normalizeKiwiArticul(art)) continue;
      if (!target.test(instArt)) continue;
      if (isConnectorAdapterArt(instArt, String(inst.name || ""))) continue;
      linkPair(inst, opt, "option");
    }
  }

  return { links, byKind };
}

export type KiwiFamilyMember = {
  /** Match against normalizeKiwiArticul(metadata.articul) */
  articul: string;
  description: string;
  /** Optional title override for this member. */
  name?: string;
  /** Optional char patches (merged by name). */
  chars?: Array<{ name: string; value: string }>;
};

/**
 * Wire a priced family: every member stays visible; each gets mods table of siblings
 * (and itself) plus bidirectional soputst.
 */
export function applyKiwiPricedFamily(
  products: ProductRaw[],
  members: KiwiFamilyMember[],
): { linked: string[]; missing: string[] } {
  const byArt = new Map<string, ProductRaw>();
  for (const p of products) {
    if (String(p.vendor || p.metadata?.brand || "").toUpperCase() !== "KIWI") continue;
    byArt.set(normalizeKiwiArticul(String(p.metadata?.articul || "")), p);
  }

  const resolved: Array<{
    member: KiwiFamilyMember;
    product: ProductRaw;
  }> = [];
  const missing: string[] = [];
  for (const member of members) {
    const product = byArt.get(normalizeKiwiArticul(member.articul));
    if (!product) {
      missing.push(member.articul);
      continue;
    }
    resolved.push({ member, product });
  }
  if (resolved.length < 2) {
    return { linked: resolved.map((r) => r.product.sku), missing };
  }

  const allSkus = resolved.map((r) => r.product.sku);

  for (const { member, product } of resolved) {
    product.visible = true;
    if (member.name) {
      product.name = member.name;
      product.original_name = member.name;
    }
    if (member.chars?.length) {
      const existingItems =
        Array.isArray(product.metadata?.chars) && product.metadata.chars[0]?.items
          ? [...product.metadata.chars[0].items]
          : [];
      const byName = new Map(existingItems.map((i) => [i.name, i]));
      for (const c of member.chars) byName.set(c.name, c);
      product.metadata = {
        ...product.metadata,
        chars: [{ name: "Характеристики", items: [...byName.values()] }],
      };
    }

    const modRows: KiwiModRow[] = resolved.map(({ member: m, product: p }) => ({
      model: String(p.metadata?.articul || m.articul),
      description: m.description,
      sku: p.sku,
      price: typeof p.price === "number" ? p.price : null,
      currency: p.currency || p.currency_code || "BYN",
    }));

    const desc = String(product.metadata?.description || "");
    product.metadata = {
      ...product.metadata,
      description: appendKiwiModifications(desc, modRows),
    };
    mergeSoputst(
      product,
      allSkus.filter((s) => s !== product.sku),
    );
  }

  return { linked: allSkus, missing };
}

/** Hide catalog holes that have no useful content (even if a stub price exists). */
export const KIWI_HOLLOW_ARTICULS = [
  "4230",
  "4231",
  "4232",
  "4233",
  "423X-VFL",
  "4330",
  "4331",
  "4360",
  "4361",
  "OT520D",
  "СS3",
  "CS3",
] as const;

export function hideKiwiHollowProducts(products: ProductRaw[]): string[] {
  const hollow = new Set(KIWI_HOLLOW_ARTICULS.map((a) => normalizeKiwiArticul(a)));
  const hidden: string[] = [];
  for (const p of products) {
    if (String(p.vendor || p.metadata?.brand || "").toUpperCase() !== "KIWI") continue;
    const art = normalizeKiwiArticul(String(p.metadata?.articul || ""));
    if (!hollow.has(art)) continue;
    const hasDesc = Boolean(String(p.metadata?.description || "").trim());
    const hasChars = Array.isArray(p.metadata?.chars) && p.metadata.chars.some((g) => g.items?.length);
    const hasPics = Array.isArray(p.metadata?.pictures) && p.metadata.pictures.length > 0;
    if (hasDesc || hasChars || hasPics) {
      // Still treat listed hollow articuls as hide targets per plan.
    }
    p.visible = false;
    p.metadata = { ...p.metadata, absent_from_price: true };
    hidden.push(`${p.sku} ${p.metadata?.articul}`);
  }
  return hidden;
}
