import * as cheerio from "cheerio";
import { fetchTextWithCurlFallback } from "@/lib/microinform/http-fetch";
import type { NewsHtmlSelectors, NewsSource } from "@/lib/types";
import type { IncomingNewsDraft } from "./store";
import { absoluteUrl, parseLooseDate, stripHtml } from "./normalize";

function requireSelectors(source: NewsSource): NewsHtmlSelectors {
  if (!source.selectors?.item || !source.selectors.title || !source.selectors.link) {
    throw new Error(`HTML source ${source.id} is missing required selectors`);
  }
  return source.selectors;
}

export function parseHtmlNewsList(
  html: string,
  selectors: NewsHtmlSelectors,
  baseUrl?: string
): IncomingNewsDraft[] {
  const $ = cheerio.load(html);
  const items = $(selectors.item).toArray();
  const out: IncomingNewsDraft[] = [];
  const seen = new Set<string>();

  for (const node of items) {
    const $item = $(node);
    const $link = $item.find(selectors.link).first();
    const href = ($link.attr("href") || "").trim();
    const url = absoluteUrl(href, baseUrl);
    if (!url || seen.has(url)) continue;

    const title =
      ($item.find(selectors.title).first().text() || "").replace(/\s+/g, " ").trim() ||
      ($link.text() || "").replace(/\s+/g, " ").trim();
    if (!title) continue;

    let summary = "";
    if (selectors.summary) {
      summary = stripHtml($item.find(selectors.summary).first().html() || "", 400);
    }

    let publishedAt: string | null = null;
    if (selectors.date) {
      const $date = $item.find(selectors.date).first();
      const dateAttr = ($date.attr("datetime") || "").trim();
      const dateText = ($date.text() || "").replace(/\s+/g, " ").trim();
      publishedAt = parseLooseDate(dateAttr) || parseLooseDate(dateText);
    }

    let imageUrl: string | null = null;
    if (selectors.image) {
      const $img = $item.find(selectors.image).first();
      let src = ($img.attr("src") || $img.attr("data-src") || "").trim();
      if (!src) {
        const style = $img.attr("style") || "";
        const bg = /background-image:\s*url\(\s*['"]?([^)'"]+)['"]?\s*\)/i.exec(style);
        if (bg?.[1]) src = bg[1].trim();
      }
      if (src) imageUrl = absoluteUrl(src, baseUrl);
    }

    seen.add(url);
    out.push({
      title,
      url,
      summary,
      publishedAt,
      imageUrl,
    });
  }

  return out;
}

export async function fetchHtmlDrafts(source: NewsSource): Promise<IncomingNewsDraft[]> {
  const listUrl = source.listUrl?.trim();
  if (!listUrl) {
    throw new Error(`HTML source ${source.id} has no listUrl`);
  }
  const selectors = requireSelectors(source);
  const base = source.baseUrl?.trim() || listUrl;
  const urls = [
    listUrl,
    ...(Array.isArray(source.listUrls)
      ? source.listUrls.map((u) => u.trim()).filter(Boolean)
      : []),
  ];

  const all: IncomingNewsDraft[] = [];
  const seen = new Set<string>();
  for (const url of urls) {
    const html = await fetchTextWithCurlFallback(url);
    if (!html || html.length < 50) {
      throw new Error(`Empty HTML response from ${url}`);
    }
    for (const draft of parseHtmlNewsList(html, selectors, base)) {
      const key = draft.url.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push(draft);
    }
  }
  return all;
}
