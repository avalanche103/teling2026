import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import {
  readSettings,
  writeSettings,
  type LanUnionSettings,
} from "@/lib/lan-union/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const auth = await requireApiSession(["admin", "employee"]);
  if (!auth.ok) return auth.response;
  return NextResponse.json(readSettings(), {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiSession(["admin", "employee"]);
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json()) as Partial<LanUnionSettings>;
    const current = readSettings();
    const next: LanUnionSettings = {
      rubToBynRate:
        typeof body.rubToBynRate === "number" &&
        Number.isFinite(body.rubToBynRate) &&
        body.rubToBynRate > 0
          ? body.rubToBynRate
          : current.rubToBynRate,
      markupPercent:
        typeof body.markupPercent === "number" && Number.isFinite(body.markupPercent)
          ? Math.max(0, body.markupPercent)
          : current.markupPercent,
      statusDeliveryMap:
        body.statusDeliveryMap && typeof body.statusDeliveryMap === "object"
          ? { ...current.statusDeliveryMap, ...body.statusDeliveryMap }
          : current.statusDeliveryMap,
      skipStatuses: Array.isArray(body.skipStatuses)
        ? body.skipStatuses.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : current.skipStatuses,
    };
    writeSettings(next);
    return NextResponse.json(next);
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить настройки" }, { status: 500 });
  }
}
