import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { syncAllSources } from "@/lib/news";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 120;

async function requireEditor() {
  const session = await getSession();
  if (!session || !["admin", "employee"].includes(session.user.role)) {
    return null;
  }
  return session;
}

export async function POST(request: NextRequest) {
  try {
    if (!(await requireEditor())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let sourceIds: string[] | undefined;
    try {
      const body = await request.json();
      if (Array.isArray(body?.sourceIds)) {
        sourceIds = body.sourceIds.filter((id: unknown) => typeof id === "string");
      }
    } catch {
      // empty body is fine
    }

    const result = await syncAllSources({
      onlyEnabled: true,
      sourceIds,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error syncing news:", error);
    return NextResponse.json({ error: "Failed to sync news" }, { status: 500 });
  }
}
