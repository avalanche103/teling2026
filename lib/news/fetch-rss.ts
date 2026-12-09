import * as cheerio from "cheerio";
import { fetchTextWithCurlFallback } from "@/lib/microinform/http-fetch";
import type { IncomingNewsDraft } from "./store";
import { absoluteUrl, parseLooseDate, stripHtml } from "./normalize";

type CheerioRoot = ReturnType<typeof cheerio.load>;
type CheerioNode = Parameters<CheerioRoot>[0];

function textOf($el: ReturnType<CheerioRoot>): string {
  const cdata = $el.html() || "";
  const stripped = stripHtml(cdata, 2000);
  if (stripped) return stripped;
  return ($el.text() || "").trim();
}

function firstLink($: CheerioRoot, item: CheerioNode): string {
  const $item = $(item);
  const linkEl = $item.find("link").first();
  const hrefAttr = linkEl.attr("href");
  if (hrefAttr?.trim()) return hrefAttr.trim();
  const linkText = (linkEl.text() || "").trim();
  if (linkText) return linkText;

  const atomLink =
    $item.find("link[rel='alternate']").attr("href") ||
    $item.find("link[type='text/html']").attr("href") ||
    $item.find("link").attr("href");
  if (atomLink?.trim()) return atomLink.trim();

  const guid = $item.find("guid").first();
  if (guid.attr("isPermaLink") !== "false") {
    const guidText = (guid.text() || "").trim();
    if (/^https?:\/\//i.test(guidText)) return guidText;
  }
  return "";
}

function itemImage($: CheerioRoot, item: CheerioNode): string | null {
  const $item = $(item);
  const enclosure = $item.find("enclosure[type^='image']").attr("url");
  if (enclosure) return enclosure.trim();
  const media =
    $item.find("media\\:content").attr("url") ||
    $item.find("media\\:thumbnail").attr("url") ||
    $item.find("content").attr("url");
  if (media) return media.trim();
  return null;
}

/** Parse RSS 2.0 / Atom XML into draft items. */
export function parseRssXml(xml: string, baseUrl?: string): IncomingNewsDraft[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const nodes = $("item, entry").toArray();
  const out: IncomingNewsDraft[] = [];

  for (const node of nodes) {
    const $item = $(node);
    const title = textOf($item.find("title").first());
    const rawLink = firstLink($, node);
    const url = absoluteUrl(rawLink, baseUrl);
    if (!title || !url) continue;

    const summaryRaw =
      $item.find("description").first().html() ||
      $item.find("summary").first().html() ||
      $item.find("content").first().html() ||
      $item.find("content\\:encoded").first().html() ||
      "";
    const summary = stripHtml(summaryRaw || "", 400);

    const dateRaw =
      ($item.find("pubDate").first().text() || "").trim() ||
      ($item.find("published").first().text() || "").trim() ||
      ($item.find("updated").first().text() || "").trim() ||
      ($item.find("dc\\:date").first().text() || "").trim();

    const guid =
      ($item.find("guid").first().text() || "").trim() ||
      ($item.find("id").first().text() || "").trim() ||
      null;

    out.push({
      title,
      url,
      summary,
      publishedAt: parseLooseDate(dateRaw),
      imageUrl: itemImage($, node),
      guid,
    });
  }

  return out;
}

export async function fetchRssDrafts(feedUrl: string): Promise<IncomingNewsDraft[]> {
  const xml = await fetchTextWithCurlFallback(feedUrl);
  if (!xml || xml.length < 20) {
    throw new Error(`Empty RSS response from ${feedUrl}`);
  }
  if (!/<rss[\s>]|<feed[\s>]/i.test(xml) && !/<item[\s>]|<entry[\s>]/i.test(xml)) {
    throw new Error(`Response from ${feedUrl} does not look like RSS/Atom`);
  }
  return parseRssXml(xml, feedUrl);
}
