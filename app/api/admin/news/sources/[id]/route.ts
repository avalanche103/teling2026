import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getNewsSource, patchNewsSource } from "@/lib/news";
import type { NewsHtmlSelectors, NewsSourceType } from "@/lib/types";

type RouteParams = Promise<{ id: string }>;

async function requireEditor() {
  const session = await getSession();
  if (!session || !["admin", "employee"].includes(session.user.role)) {
    return null;
  }
  return session;
}

function parseSelectors(value: unknown): NewsHtmlSelectors | undefined {
  if (!value || typeof value !== "object") return undefined;
  const s = value as Record<string, unknown>;
  if (
    typeof s.item !== "string" ||
    typeof s.title !== "string" ||
    typeof s.link !== "string"
  ) {
    return undefined;
  }
  return {
    item: s.item.trim(),
    title: s.title.trim(),
    link: s.link.trim(),
    date: typeof s.date === "string" ? s.date.trim() : undefined,
    summary: typeof s.summary === "string" ? s.summary.trim() : undefined,
    image: typeof s.image === "string" ? s.image.trim() : undefined,
  };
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

    const existing = await getNewsSource(id);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const patch: Parameters<typeof patchNewsSource>[1] = {};

    if (typeof body.brand === "string") patch.brand = body.brand.trim();
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (body.type === "rss" || body.type === "html") {
      patch.type = body.type as NewsSourceType;
    }
    if (typeof body.feedUrl === "string") patch.feedUrl = body.feedUrl.trim();
    if (typeof body.listUrl === "string") patch.listUrl = body.listUrl.trim();
    if (typeof body.baseUrl === "string") patch.baseUrl = body.baseUrl.trim();
    if (body.selectors !== undefined) {
      const selectors = parseSelectors(body.selectors);
      if (!selectors && body.selectors !== null) {
        return NextResponse.json(
          { error: "Invalid selectors (need item/title/link)" },
          { status: 400 }
        );
      }
      patch.selectors = selectors;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const source = await patchNewsSource(id, patch);
    return NextResponse.json({ source });
  } catch (error) {
    console.error("Error patching news source:", error);
    return NextResponse.json({ error: "Failed to update source" }, { status: 500 });
  }
}
