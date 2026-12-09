import path from "path";

export const LAN_UNION_DIR = path.join(process.cwd(), "data", "lan-union");
export const SETTINGS_PATH = path.join(LAN_UNION_DIR, "settings.json");
export const STATE_PATH = path.join(LAN_UNION_DIR, "state.json");
export const SECTION_MAP_PATH = path.join(LAN_UNION_DIR, "section-map.json");
export const PRICE_CACHE_PATH = path.join(LAN_UNION_DIR, "price-cache.xls");
export const PRICE_BOOK_CACHE_PATH = path.join(LAN_UNION_DIR, "price-book.json");
export const URL_MAP_PATH = path.join(LAN_UNION_DIR, "url-map.json");
export const PRODUCTS_PATH = path.join(process.cwd(), "data", "products.lan-union.json");
export const SECTIONS_PATH = path.join(process.cwd(), "data", "sections.json");
export const SSD_PRODUCTS_PATH = path.join(process.cwd(), "data", "products.json");
export const MICROINFORM_PRODUCTS_PATH = path.join(
  process.cwd(),
  "data",
  "products.microinform.json",
);
export const CONCEPT_PRODUCTS_PATH = path.join(process.cwd(), "data", "products.concept.json");
export const PUBLIC_IMAGES_DIR = path.join(process.cwd(), "public", "images");
