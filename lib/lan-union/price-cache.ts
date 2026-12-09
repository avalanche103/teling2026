import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { LAN_UNION_DIR, PRICE_BOOK_CACHE_PATH, PRICE_CACHE_PATH } from "./paths";
import { parseLanUnionPriceBuffer, type ParsedLanUnionPriceBook } from "./parse-price";

function ensureDir(): void {
  if (!existsSync(LAN_UNION_DIR)) mkdirSync(LAN_UNION_DIR, { recursive: true });
}

export function cacheLanUnionPriceFile(
  buffer: Buffer,
  sourceName: string,
): ParsedLanUnionPriceBook {
  ensureDir();
  writeFileSync(PRICE_CACHE_PATH, buffer);
  const book = parseLanUnionPriceBuffer(buffer, sourceName);
  writeFileSync(PRICE_BOOK_CACHE_PATH, JSON.stringify(book, null, 2), "utf-8");
  return book;
}

export function readCachedLanUnionPriceBook(): ParsedLanUnionPriceBook | null {
  if (existsSync(PRICE_BOOK_CACHE_PATH)) {
    try {
      return JSON.parse(readFileSync(PRICE_BOOK_CACHE_PATH, "utf-8")) as ParsedLanUnionPriceBook;
    } catch {
      /* fall through */
    }
  }
  if (!existsSync(PRICE_CACHE_PATH)) return null;
  const buffer = readFileSync(PRICE_CACHE_PATH);
  const book = parseLanUnionPriceBuffer(buffer, "price-cache.xls");
  writeFileSync(PRICE_BOOK_CACHE_PATH, JSON.stringify(book, null, 2), "utf-8");
  return book;
}
