import * as cheerio from "cheerio";
import { fetchTextWithCurlFallback } from "@/lib/microinform/http-fetch";
import { cleanArticleBody, unwrapPartnerChrome } from "./clean-body";
import { absoluteUrl } from "./normalize";
import { htmlToPlainSummary, sanitizeArticleHtml } from "./sanitize";

export type FetchedArticle = {
  bodyHtml: string;
  summary: string;
  imageUrl: string | null;
  title?: string;
};

const HOST_SELECTORS: { test: RegExp; selectors: string[] }[] = [
  // Prefer .news-body only — #content also includes breadcrumbs/title chrome.
  { test: /dlink\.(ru|com)/i, selectors: [".news-body", "#content .news-body"] },
  { test: /moxa\.com/i, selectors: [".text-editor", ".body-section .text-editor", "article"] },
  { test: /exfo\.com/i, selectors: [".prose", "article", "main", "#main"] },
  { test: /aten\.com/i, selectors: ["article", ".news-detail", ".content"] },
  {
    test: /ssd\.ru/i,
    selectors: [
      ".js-article-detail-text",
      ".entry-section.text",
      ".article-layout__main .entry-section",
      ".news-detail",
    ],
  },
  {
    test: /lan-union\.ru/i,
    selectors: [".com-content-article__body", "article .item-page", "article"],
  },
  {
    test: /kiwitech\.ru/i,
    // Prefer description content only — avoid .detail.news chrome (chips / top-meta).
    selectors: [
      ".detail-block.desc .content",
      ".detail-block.desc",
      ".detail.news .introtext",
      ".detail.news .content",
    ],
  },
];

const GENERIC_SELECTORS = [
  "article",
  "[itemprop=articleBody]",
  ".article-body",
  ".article-content",
  ".entry-content",
  ".news-body",
  ".news-content",
  ".post-content",
  ".rich-text",
  ".prose",
  "main",
  "#content",
];

function stripChromeClone(el: { clone: () => any; length: number }) {
  if (!el.length) {
    return { html: () => "", text: () => "" };
  }
  const clone = el.clone();
  clone
    .find(
      "nav, header, footer, aside, script, style, .share, .social, .related, .top-meta, .chip, .detail-image"
    )
    .remove();
  return clone;
}

/** Kiwitech: introtext (sans chips) + description content, not the chrome shell. */
function pickKiwitechBody($: ReturnType<typeof cheerio.load>): string {
  const intro = stripChromeClone($(".detail.news .introtext").first());
  const content = stripChromeClone($(".detail-block.desc .content").first());
  const fallback = stripChromeClone($(".detail-block.desc").first());

  const introText = intro.text().replace(/\s+/g, " ").trim();
  let introHtml = (intro.html() || "").trim();
  // Bare text nodes without a block wrapper → wrap in <p>.
  if (introHtml && !/<(p|div|h[1-6]|ul|ol|table)\b/i.test(introHtml)) {
    introHtml = `<p>${introHtml}</p>`;
  }

  let contentHtml = (content.html() || "").trim();
  if (!contentHtml) contentHtml = (fallback.html() || "").trim();
  const contentText = contentHtml
    ? cheerio.load(`<div id="x">${contentHtml}</div>`)("#x").text().replace(/\s+/g, " ").trim()
    : "";

  const parts: string[] = [];
  if (introHtml && introText.length >= 40) {
    // Skip intro when the description already starts with the same lead.
    const lead = introText.slice(0, Math.min(80, introText.length)).toLowerCase();
    if (!contentText.toLowerCase().startsWith(lead)) {
      parts.push(introHtml);
    }
  }
  if (contentHtml && contentText.length >= 40) {
    parts.push(contentHtml);
  }
  const combined = parts.join("\n");
  if (combined.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length >= 80) {
    return combined;
  }
  return "";
}

function pickBodyHtml($: ReturnType<typeof cheerio.load>, pageUrl: string): string {
  if (/kiwitech\.ru/i.test(pageUrl)) {
    const kiwi = pickKiwitechBody($);
    if (kiwi) return kiwi;
  }

  const hostSelectors =
    HOST_SELECTORS.find((row) => row.test.test(pageUrl))?.selectors || [];
  const selectors = [...hostSelectors, ...GENERIC_SELECTORS];

  for (const sel of selectors) {
    const el = $(sel).first();
    if (!el.length) continue;
    const clone = stripChromeClone($, el);
    const html = (clone.html() || "").trim();
    const text = clone.text().replace(/\s+/g, " ").trim();
    if (text.length >= 120 && html.length >= 80) {
      return html;
    }
  }

  // Fallback: largest plausible content block
  let bestHtml = "";
  let bestLen = 0;
  $("div, section").each((_, el) => {
    const cls = (($(el).attr("class") || "") + " " + ($(el).attr("id") || "")).toLowerCase();
    if (/(nav|menu|header|footer|sidebar|cookie|share|related|comment)/.test(cls)) return;
    if (!/(content|body|article|news|detail|rich|text|post|prose)/.test(cls) && !cls.includes("editor")) {
      return;
    }
    const clone = $(el).clone();
    clone.find("nav, header, footer, aside, script, style").remove();
    const text = clone.text().replace(/\s+/g, " ").trim();
    if (text.length > bestLen) {
      bestLen = text.length;
      bestHtml = (clone.html() || "").trim();
    }
  });
  return bestLen >= 120 ? bestHtml : "";
}

function isWeakHeroUrl(url: string): boolean {
  return /logo|icon|sprite|favicon|subscription|placeholder|1x1/i.test(url);
}

function pickImage($: ReturnType<typeof cheerio.load>, pageUrl: string): string | null {
  const candidates = [
    $('meta[property="og:image"]').attr("content")?.trim(),
    $('meta[name="twitter:image"]').attr("content")?.trim(),
    $('meta[itemprop="image"]').attr("content")?.trim(),
    $(".detail-image img, .js-article-detail-text img, .entry-section.text img, .news-body img, .text-editor img, .prose img, article img, main img")
      .first()
      .attr("src")
      ?.trim(),
  ].filter(Boolean) as string[];

  for (const raw of candidates) {
    const abs = absoluteUrl(raw, pageUrl);
    if (abs && !isWeakHeroUrl(abs)) return abs;
  }
  return null;
}

export function extractArticleFromHtml(html: string, pageUrl: string): FetchedArticle {
  const $ = cheerio.load(html);
  const rawBody = pickBodyHtml($, pageUrl);
  if (!rawBody) {
    throw new Error(`Could not extract article body from ${pageUrl}`);
  }
  // Unwrap partner widgets while class hooks still exist, then strip attrs.
  let bodyHtml = sanitizeArticleHtml(unwrapPartnerChrome(rawBody), pageUrl);
  const imageUrl = pickImage($, pageUrl) || pickFirstBodyImage(bodyHtml);
  const pageTitle =
    $(".detail.news h1, h1").first().text().replace(/\s+/g, " ").trim() ||
    $('meta[property="og:title"]').attr("content")?.trim() ||
    "";
  bodyHtml = cleanArticleBody(bodyHtml, { heroUrl: imageUrl, title: pageTitle });
  if (!bodyHtml || stripLen(bodyHtml) < 80) {
    throw new Error(`Article body too short after sanitize: ${pageUrl}`);
  }
  return {
    bodyHtml,
    summary: htmlToPlainSummary(bodyHtml, 400),
    imageUrl,
    title: pageTitle || undefined,
  };
}

function pickFirstBodyImage(bodyHtml: string): string | null {
  const $ = cheerio.load(`<div id="r">${bodyHtml}</div>`);
  const src = $("#r img").first().attr("src")?.trim();
  return src || null;
}

function stripLen(html: string): number {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;
}

export async function fetchArticle(pageUrl: string): Promise<FetchedArticle> {
  const html = await fetchTextWithCurlFallback(pageUrl);
  if (!html || html.length < 100) {
    throw new Error(`Empty article response from ${pageUrl}`);
  }
  return extractArticleFromHtml(html, pageUrl);
}
