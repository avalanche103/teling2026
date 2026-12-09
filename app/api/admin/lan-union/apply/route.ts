import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { invalidateProductCaches, invalidateSectionCaches } from "@/lib/data";
import { readCachedLanUnionPriceBook } from "@/lib/lan-union/price-cache";
import { applyLanUnionCatalog } from "@/lib/lan-union/sync";
import type { LanUnionSettings, SectionMap } from "@/lib/lan-union/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await requireApiSession(["admin", "employee"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      sectionMap: SectionMap;
      settings?: Partial<LanUnionSettings>;
    };
    if (!body.sectionMap || typeof body.sectionMap !== "object") {
      return NextResponse.json({ error: "Нужна карта разделов sectionMap" }, { status: 400 });
    }

    const book = readCachedLanUnionPriceBook();
    if (!book) {
      return NextResponse.json(
        { error: "Нет данных: загрузите прайс Lan Union (.xls)." },
        { status: 400 },
      );
    }

    const result = applyLanUnionCatalog({
      book,
      sectionMapInput: body.sectionMap,
      settingsPatch: body.settings,
    });
    invalidateProductCaches();
    invalidateSectionCaches();

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Не удалось применить каталог",
      },
      { status: 500 },
    );
  }
}
