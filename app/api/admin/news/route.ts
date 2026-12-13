import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { createNewsItem, enrichNewsBodies, getNewsItem, listNewsItems } from "@/lib/news";
import type { NewsItemStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function requireEditor() {
  const session = await getSession();
  if (!session || !["admin", "employee"].includes(session.user.role)) {
    return null;
  }
  return session;
}

export async function GET(request: NextRequest) {
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const statusParam = request.nextUrl.searchParams.get("status");
    const status =
      statusParam === "draft" || statusParam === "published" || statusParam === "hidden"
        ? (statusParam as NewsItemStatus)
        : undefined;

    const items = await listNewsItems(status);
    return NextResponse.json({ items });
  } catch (error) {
    console.error("Error listing news:", error);
    return NextResponse.json({ error: "Failed to list news" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const brand = typeof body.brand === "string" ? body.brand.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : "";
    const publishedAt =
      typeof body.publishedAt === "string" && body.publishedAt.trim()
        ? body.publishedAt.trim()
        : undefined;
    const imageUrl =
      typeof body.imageUrl === "string" && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : null;

    if (!title || !url || !brand) {
      return NextResponse.json(
        { error: "title, url and brand are required" },
        { status: 400 }
      );
    }

    const item = await createNewsItem({
      sourceId: "manual",
      brand,
      title,
      summary,
      url,
      publishedAt,
      imageUrl,
      status: "draft",
    });

    // Mirror full article body onto our page when a source URL is provided.
    if (url) {
      await enrichNewsBodies({ limit: 1, onlyIds: [item.id] });
      const refreshed = (await getNewsItem(item.id)) || item;
      return NextResponse.json({ item: refreshed }, { status: 201 });
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create news";
    const status = /already exists/i.test(message) ? 409 : 500;
    console.error("Error creating news:", error);
    return NextResponse.json({ error: message }, { status });
  }
}
