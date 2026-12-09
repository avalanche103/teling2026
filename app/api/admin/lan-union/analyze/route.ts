import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { analyzeFromCaches } from "@/lib/lan-union/sync";
import type { SectionMap } from "@/lib/lan-union/store";
import { readSections } from "@/lib/lan-union/store";
import { readCachedLanUnionPriceBook } from "@/lib/lan-union/price-cache";
import { readLanUnionProducts } from "@/lib/lan-union/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const auth = await requireApiSession(["admin", "employee"]);
  if (!auth.ok) return auth.response;

  const book = readCachedLanUnionPriceBook();
  const analysis = analyzeFromCaches();
  const catalogSections = readSections().map((s) => ({
    id: s.id,
    name: s.name,
    parent: s.parent,
    external_id: s.external_id,
    selected_filters: s.metadata?.selected_filters || [],
  }));
  const products = readLanUnionProducts();

  return NextResponse.json({
    price: book
      ? {
          fetchedAt: book.fetchedAt,
          sourceName: book.sourceName,
          sheetName: book.sheetName,
          productCount: book.products.length,
          skippedOptical: book.skippedOptical,
          skippedDiscontinued: book.skippedDiscontinued,
          totalSheetProducts: book.totalSheetProducts,
        }
      : null,
    storeCount: products.length,
    pendingCount: products.filter((p) => p.metadata?.import_status === "new").length,
    analysis,
    catalogSections,
  });
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["admin", "employee"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { sectionMap?: SectionMap };
    const analysis = analyzeFromCaches(body.sectionMap);
    return NextResponse.json({ analysis });
  } catch {
    return NextResponse.json({ error: "Не удалось проанализировать каталог" }, { status: 500 });
  }
}
