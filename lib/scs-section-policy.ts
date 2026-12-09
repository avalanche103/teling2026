/**
 * Copper SCS shelf policy: in patch/cable component sections only Lan Union
 * and TELING may appear on the public site. Competitors (usually SSD brands)
 * stay hidden even if present in products.json after an import.
 */

export const SCS_COPPER_SECTION_IDS = new Set([
  512, 513, 514, 515, 686, 687, 688, 689,
]);

/** Brands allowed to show in SCS copper sections. */
export const SCS_COPPER_ALLOWED_BRANDS = ["LAN UNION", "ЛАН ЮНИОН", "TELING"] as const;

function normalizeBrandToken(value: string | null | undefined): string {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function brandAllowed(token: string): boolean {
  if (!token) return false;
  for (const allowed of SCS_COPPER_ALLOWED_BRANDS) {
    if (token === allowed || token.startsWith(`${allowed} `)) return true;
  }
  // Latin/spacing variants: "Lan-Union", "LANUNION"
  const compact = token.replace(/[\s\-_.]+/g, "");
  if (compact === "LANUNION" || compact === "ЛАНЮНИОН" || compact === "TELING") {
    return true;
  }
  return false;
}

/**
 * True when a product may be shown publicly inside SCS copper sections.
 * Products outside those sections are unaffected (returns true).
 */
export function isAllowedInScsCopperSection(params: {
  sectionId: number | null | undefined;
  vendor?: string | null;
  brand?: string | null;
  supplier?: string | null;
}): boolean {
  const sectionId = params.sectionId;
  if (sectionId == null || !SCS_COPPER_SECTION_IDS.has(sectionId)) return true;

  // Dedicated Lan Union feed always allowed in these sections.
  if (String(params.supplier || "").toLowerCase() === "lan-union") return true;

  const tokens = [params.brand, params.vendor].map(normalizeBrandToken).filter(Boolean);
  return tokens.some(brandAllowed);
}
