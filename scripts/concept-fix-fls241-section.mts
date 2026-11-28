import { defaultSectionIdForExfo } from "../lib/concept/section-hints";
import { readConceptProducts, writeConceptProducts, readSections } from "../lib/concept/store";

const products = readConceptProducts();
const byId = new Map(readSections().map((s) => [s.id, s]));
const p = products.find((x) => x.sku === "920000-00141");
if (!p) {
  console.log("not found");
  process.exit(0);
}
const nextId = defaultSectionIdForExfo(p.name || "", p.metadata?.articul || "");
const next = byId.get(nextId);
console.log({
  from: p.section_id,
  to: nextId,
  name: next?.name,
  art: p.metadata?.articul,
});
if (next && p.section_id !== next.id) {
  p.section_id = next.id;
  p.section_name = next.name;
  p.metadata = { ...p.metadata, type: next.name, sections: [next.id] };
  writeConceptProducts(products);
}
