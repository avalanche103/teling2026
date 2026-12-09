import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { readNewsSources, upsertNewsSource } from "@/lib/news";
import type { NewsHtmlSelectors, NewsSourceType } from "@/lib/types";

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

export async function GET() {
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    const sources = await readNewsSources();
    return NextResponse.json({ sources });
  } catch (error) {
    console.error("Error listing news sources:", error);
    return NextResponse.json({ error: "Failed to list sources" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const body = await request.json();
    const brand = typeof body.brand === "string" ? body.brand.trim() : "";
    const type = body.type as NewsSourceType;
    if (!brand || (type !== "rss" && type !== "html")) {
      return NextResponse.json(
        { error: "brand and type (rss|html) are required" },
        { status: 400 }
      );
    }

    if (type === "rss" && !(typeof body.feedUrl === "string" && body.feedUrl.trim())) {
      return NextResponse.json({ error: "feedUrl is required for rss" }, { status: 400 });
    }
    if (type === "html") {
      if (!(typeof body.listUrl === "string" && body.listUrl.trim())) {
        return NextResponse.json({ error: "listUrl is required for html" }, { status: 400 });
      }
      const selectors = parseSelectors(body.selectors);
      if (!selectors) {
        return NextResponse.json(
          { error: "selectors.item/title/link are required for html" },
          { status: 400 }
        );
      }
    }

    const source = await upsertNewsSource({
      id: typeof body.id === "string" ? body.id.trim() : undefined,
      brand,
      type,
      enabled: body.enabled !== false,
      feedUrl: typeof body.feedUrl === "string" ? body.feedUrl : undefined,
      listUrl: typeof body.listUrl === "string" ? body.listUrl : undefined,
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
      selectors: parseSelectors(body.selectors),
    });

    return NextResponse.json({ source }, { status: 201 });
  } catch (error) {
    console.error("Error creating news source:", error);
    return NextResponse.json({ error: "Failed to create source" }, { status: 500 });
  }
}
