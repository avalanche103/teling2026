import type { ProductRaw, SectionRaw } from "@/lib/types";
import { computeLanUnionPrice } from "./pricing";
import { allocateId, allocateSku } from "./sku";
import {
  statusToTimeDelivery,
  type LanUnionSettings,
  type LanUnionState,
} from "./store";

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function normalizeLanUnionArticul(articul: string): string {
  return String(articul || "").replace(/\s+/g, " ").trim();
}

export function buildLanUnionProduct(params: {
  articul: string;
  name: string;
  rub: number | null;
  unit: string;
  status: string;
  section: SectionRaw;
  sectionTitle: string;
  settings: LanUnionSettings;
  state: LanUnionState;
  occupiedSkus: Set<string>;
  previous?: ProductRaw | null;
  onRequest?: boolean;
}): ProductRaw {
  const {
    name,
    unit,
    status,
    section,
    sectionTitle,
    settings,
    state,
    occupiedSkus,
    previous,
  } = params;

  const articul = normalizeLanUnionArticul(params.articul);
  const sku = allocateSku(state, articul, occupiedSkus);
  occupiedSkus.add(sku);
  const id = allocateId(state, articul);

  const onRequest = Boolean(params.onRequest) || !(params.rub && params.rub > 0);
  const priced = onRequest
    ? { price: 0, priceWithoutVat: 0, vatAmount: 0, costByn: 0 }
    : computeLanUnionPrice(params.rub || 0, settings.rubToBynRate, settings.markupPercent);

  const isNew = !previous;
  const pendingNew = isNew || previous?.metadata?.import_status === "new";
  const wasAbsent = previous?.metadata?.absent_from_price === true;

  let visible: boolean;
  if (pendingNew) visible = false;
  else if (wasAbsent) visible = true;
  else visible = previous?.visible ?? true;

  const timeDelivery =
    statusToTimeDelivery(status, settings) ||
    (onRequest ? "По запросу" : previous?.metadata?.timeDelivery || "");

  return {
    id,
    name,
    original_name: name,
    custom_name: previous?.custom_name ?? null,
    sku,
    supplier: "lan-union",
    visible,
    section_id: section.id,
    section_name: section.name,
    price: priced.price,
    calculated_price: priced.price,
    price_override: previous?.price_override ?? null,
    price_without_vat: priced.priceWithoutVat,
    vat_amount: priced.vatAmount,
    currency: "Br",
    currency_code: "BYN",
    vendor: "Lan Union",
    metadata: {
      articul,
      type: section.name,
      url: previous?.metadata?.url || "",
      price_section: sectionTitle,
      sections: [section.id],
      brand: "Lan Union",
      unit: unit || previous?.metadata?.unit || "шт",
      minQty: 1,
      multiplicity: 1,
      timeDelivery,
      weight: previous?.metadata?.weight || 0,
      volume: previous?.metadata?.volume || 0,
      updated: nowStamp(),
      pictures: previous?.metadata?.pictures || [],
      video: previous?.metadata?.video || [],
      documents: previous?.metadata?.documents || [],
      zamena: [],
      analog: [],
      soputst: [],
      chars: previous?.metadata?.chars || [],
      description: previous?.metadata?.description || "",
      cost_price:
        !onRequest && priced.costByn > 0
          ? priced.costByn
          : (previous?.metadata?.cost_price ?? null),
      ...(pendingNew ? { import_status: "new" as const } : {}),
    },
  };
}
