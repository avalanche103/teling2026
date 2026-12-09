import { buildGoogleMerchantFeedXml } from "@/lib/google-merchant-feed";

export const dynamic = "force-dynamic";

const TTL_MS = 6 * 60 * 60 * 1000;

type FeedCache = { at: number; xml: string };
let feedCache: FeedCache | null = null;

function getFeedXml(): string {
  const now = Date.now();
  if (feedCache && now - feedCache.at < TTL_MS) {
    return feedCache.xml;
  }
  const xml = buildGoogleMerchantFeedXml();
  feedCache = { at: now, xml };
  return xml;
}

export async function GET() {
  const xml = getFeedXml();
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
