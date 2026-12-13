import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getNewsItem, patchNewsItem } from "@/lib/news";
import { revalidateNewsPaths } from "@/lib/news/revalidate";
import type { NewsItemStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type RouteParams = Promise<{ id: string }>;

async function requireEditor() {
  const session = await getSession();
  if (!session || !["admin", "employee"].includes(session.user.role)) {
    return null;
  }
  return session;
}

export async function GET(
  _request: NextRequest,
  props: { params: RouteParams }
) {
  const { id } = await props.params;
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    const item = await getNewsItem(id);
    if (!item) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (error) {
    console.error("Error fetching news item:", error);
    return NextResponse.json({ error: "Failed to fetch news item" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  props: { params: RouteParams }
) {
  const { id } = await props.params;
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const body = await request.json();
    const patch: Parameters<typeof patchNewsItem>[1] = {};

    if (typeof body.title === "string") patch.title = body.title.trim();
    if (typeof body.summary === "string") patch.summary = body.summary.trim();
    if (typeof body.url === "string") patch.url = body.url.trim();
    if (typeof body.brand === "string") patch.brand = body.brand.trim();
    if (typeof body.publishedAt === "string") patch.publishedAt = body.publishedAt.trim();
    if (typeof body.imageUrl === "string" || body.imageUrl === null) {
      patch.imageUrl = body.imageUrl;
    }
    if (
      body.status === "draft" ||
      body.status === "published" ||
      body.status === "hidden"
    ) {
      patch.status = body.status as NewsItemStatus;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const item = await patchNewsItem(id, patch);
    if (!item) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    revalidateNewsPaths(item.slug);
    return NextResponse.json({ item });
  } catch (error) {
    console.error("Error patching news item:", error);
    return NextResponse.json({ error: "Failed to update news item" }, { status: 500 });
  }
}
