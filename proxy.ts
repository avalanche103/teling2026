import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const APEX_HOST = "teling.by";

function requestHost(request: NextRequest): string {
  const raw = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  return raw.split(",")[0]?.trim().split(":")[0]?.toLowerCase() || "";
}

/** Strip trailing slash except for `/` so www/http chains land on the final URL in one hop. */
function withoutTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function proxy(request: NextRequest) {
  const host = requestHost(request);
  const { pathname, search } = request.nextUrl;
  const canonicalPath = withoutTrailingSlash(pathname);

  if (host === `www.${APEX_HOST}`) {
    return NextResponse.redirect(
      `https://${APEX_HOST}${canonicalPath}${search}`,
      301,
    );
  }

  if (pathname === "/upload" || pathname.startsWith("/upload/")) {
    return new NextResponse("Gone", {
      status: 410,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  // Apex trailing slash → final path (covers nginx www→apex that kept the slash).
  if (pathname !== canonicalPath) {
    return NextResponse.redirect(
      `https://${APEX_HOST}${canonicalPath}${search}`,
      308,
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|ico|svg|txt|xml)$).*)",
  ],
};
