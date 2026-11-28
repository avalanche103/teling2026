/**
 * Fix bare EXFO titles (EXFO FPM-300 → proper name) and sanitize description HTML.
 * Usage: npx --yes tsx scripts/concept-fix-exfo-names-desc.mts
 */
import {
  fallbackExfoDescription,
  improveExfoDisplayName,
  isBareExfoName,
  sanitizeExfoDescriptionHtml,
} from "../lib/concept/exfo-content";
import { readConceptProducts, writeConceptProducts } from "../lib/concept/store";

const products = readConceptProducts();
let renamed = 0;
let descFixed = 0;
let descFallback = 0;

for (const p of products) {
  if ((p.vendor || "").toUpperCase() !== "EXFO") continue;

  const art = p.metadata?.articul || "";
  const section = p.section_name || p.metadata?.type || "";
  const nextName = improveExfoDisplayName(p.name || "", art, section);
  if (nextName !== p.name) {
    p.name = nextName;
    p.original_name = nextName;
    renamed += 1;
    console.log("name", p.sku, "→", nextName);
  }

  const raw = p.metadata?.description || "";
  let cleaned = sanitizeExfoDescriptionHtml(raw);
  const plain = cleaned.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain || plain.length < 50) {
    cleaned = fallbackExfoDescription(p.name, art, section);
    descFallback += 1;
  }
  if (cleaned !== raw) {
    p.metadata.description = cleaned;
    descFixed += 1;
  }

  // Drop Bitrix stub characteristic rows ("Измеритель мощности Подробное описание…").
  const chars = p.metadata?.chars || [];
  if (chars.length) {
    p.metadata.chars = chars
      .map((g) => ({
        ...g,
        items: (g.items || []).filter((it) => {
          const blob = `${it.name} ${it.value}`.replace(/\s+/g, " ").trim();
          if (/подробное описание/i.test(blob) && blob.length < 120) return false;
          if (/^измеритель мощности$/i.test(blob)) return false;
          return Boolean(blob);
        }),
      }))
      .filter((g) => (g.items || []).length > 0);
  }
}

writeConceptProducts(products);

// Report remaining bare names / thin descriptions
const leftBare = products.filter(
  (p) =>
    (p.vendor || "").toUpperCase() === "EXFO" &&
    isBareExfoName(p.name, p.metadata?.articul || ""),
);
console.log(
  JSON.stringify(
    {
      renamed,
      descFixed,
      descFallback,
      bareLeft: leftBare.map((p) => ({ sku: p.sku, name: p.name })),
      sample251: products.find((p) => p.sku === "920000-00251"),
    },
    null,
    2,
  ),
);
