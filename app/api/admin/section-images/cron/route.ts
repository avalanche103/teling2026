import { NextResponse } from "next/server";
import { rebuildSectionPopularImagesSnapshot } from "@/lib/data";
import { loadSectionPopularImagesSnapshot } from "@/lib/section-popular-images";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 120;

function authorize(request: Request): boolean {
  const secret =
    process.env.SECTION_IMAGES_CRON_SECRET?.trim() ||
    process.env.PRICE_ANALYSIS_CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match?.[1]?.trim() || "";
  return Boolean(token) && token === secret;
}

/** Daily midnight cron — rebuild section/subsection popular images snapshot. */
export async function POST(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = rebuildSectionPopularImagesSnapshot();
  return NextResponse.json({ ok: true, ...result });
}

/** Status for ops / scripts */
export async function GET(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = loadSectionPopularImagesSnapshot();
  return NextResponse.json({
    updatedAt: snapshot?.updatedAt ?? null,
    sectionCount: snapshot ? Object.keys(snapshot.bySectionId).length : 0,
  });
}
