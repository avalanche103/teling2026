import * as cheerio from "cheerio";
import { absoluteUrl, stripHtml } from "./normalize";

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "div",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "pre",
  "code",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "sup",
  "sub",
  "video",
  "source",
]);

const DROP_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "iframe",
  "object",
  "embed",
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "svg",
  "nav",
  "header",
  "footer",
  "aside",
]);

/** Keep only semantic attrs — partner class/id/data chrome is dropped. */
const KEEP_ATTRS = new Set([
  "href",
  "src",
  "alt",
  "title",
  "colspan",
  "rowspan",
  "controls",
  "playsinline",
  "preload",
  "poster",
  "type",
]);

/** Sanitize article HTML and absolutize media/links against the source page. */
export function sanitizeArticleHtml(html: string, pageUrl: string): string {
  const $ = cheerio.load(`<div id="teling-news-root">${html}</div>`);
  const root = $("#teling-news-root");

  root.find("*").each((_, el) => {
    const tag = (el as { tagName?: string }).tagName?.toLowerCase() || "";
    if (DROP_TAGS.has(tag)) {
      $(el).remove();
      return;
    }
    if (tag && !ALLOWED_TAGS.has(tag)) {
      $(el).replaceWith($(el).contents());
      return;
    }

    const attribs = { ...((el as { attribs?: Record<string, string> }).attribs || {}) };
    for (const name of Object.keys(attribs)) {
      const lower = name.toLowerCase();
      if (lower.startsWith("on") || lower === "style" || lower === "srcset") {
        $(el).removeAttr(name);
        continue;
      }
      if (lower.startsWith("data-") || lower === "class" || lower === "id") {
        $(el).removeAttr(name);
        continue;
      }
      if (
        lower === "width" ||
        lower === "height" ||
        lower === "border" ||
        lower === "align" ||
        lower === "valign" ||
        lower === "cellpadding" ||
        lower === "cellspacing" ||
        lower === "target" ||
        lower === "rel"
      ) {
        $(el).removeAttr(name);
        continue;
      }
      if (!KEEP_ATTRS.has(lower)) {
        $(el).removeAttr(name);
        continue;
      }
      if (lower === "href" || lower === "src" || lower === "poster") {
        const raw = attribs[name] || "";
        if (!raw || raw.trim().toLowerCase().startsWith("javascript:")) {
          $(el).removeAttr(name);
          continue;
        }
        $(el).attr(name, absoluteUrl(raw, pageUrl));
      }
    }
  });

  return (root.html() || "").trim();
}

const RU_MONTHS =
  "января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря";
const EN_MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december";

/** Strip press-release dateline from plain preview text. */
export function stripPlainDateline(text: string): string {
  const value = text.replace(/\u00a0/g, " ");
  const ru = new RegExp(
    `^[\\s]*[А-ЯЁA-Z][А-Яа-яЁёA-Za-z\\-]+(?:,\\s*[А-ЯЁA-Z][А-Яа-яЁёA-Za-z\\-]+)?,\\s*\\d{1,2}\\s+(?:${RU_MONTHS})\\s+\\d{4}\\s*г(?:ода)?\\.?\\s*`,
    "i"
  );
  const en = new RegExp(
    `^[\\s]*[A-Z][A-Za-z.\\-]+(?:,\\s*[A-Z][A-Za-z.\\-]+)?,\\s*(?:${EN_MONTHS})\\s+\\d{1,2},\\s*\\d{4}\\s*(?:[.:\\u00a0]|[–—-])*\\s*`,
    "i"
  );
  return value.replace(ru, "").replace(en, "").replace(/^[\s.]+/, "").trim();
}

export function htmlToPlainSummary(html: string, maxLen = 400): string {
  return stripPlainDateline(stripHtml(html, maxLen));
}
