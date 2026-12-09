import * as cheerio from "cheerio";

function normalizeImgSrc(src: string): string {
  try {
    const url = new URL(src);
    url.hash = "";
    url.search = "";
    return url.toString().toLowerCase();
  } catch {
    return src.replace(/[?#].*$/, "").toLowerCase();
  }
}

const ABOUT_HEADING =
  /^\s*(о\s+компании|about\s+(the\s+)?company|about\s+[a-z0-9][\w .-]{0,40})\s*$/i;

function isAboutCompanyNode(text: string): boolean {
  const compact = text.replace(/\s+/g, " ").trim();
  if (!compact) return false;
  if (ABOUT_HEADING.test(compact)) return true;
  // D-Link often splits "D-Link" across <strong> tags: "О компании D - Link"
  if (/^о\s+компании\s+d\s*-?\s*link$/i.test(compact.replace(/\s+/g, " "))) return true;
  return false;
}

/** Cut manufacturer "About the company" boilerplate and everything after it. */
export function stripCompanyBoilerplate(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");
  const children = root.children().toArray();

  let cutAt = -1;
  for (let i = 0; i < children.length; i += 1) {
    const text = $(children[i]).text().replace(/\s+/g, " ").trim();
    if (isAboutCompanyNode(text)) {
      cutAt = i;
      break;
    }
    // Sometimes "О компании D-Link" is inline at the start of a paragraph.
    if (/^о\s+компании\b/i.test(text) && /d-?link|moxa|exfo|aten/i.test(text) && text.length < 80) {
      cutAt = i;
      break;
    }
  }

  if (cutAt >= 0) {
    for (let i = cutAt; i < children.length; i += 1) {
      $(children[i]).remove();
    }
  }

  return (root.html() || "").trim();
}

/** Drop consecutive duplicate images and empty wrappers. */
export function dedupeBodyImages(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");
  const seen = new Set<string>();

  root.find("img").each((_, el) => {
    const src = ($(el).attr("src") || "").trim();
    if (!src) {
      $(el).remove();
      return;
    }
    const key = normalizeImgSrc(src);
    if (seen.has(key)) {
      const parent = $(el).parent();
      $(el).remove();
      if (
        parent.length &&
        parent[0] !== root[0] &&
        !parent.text().replace(/\s+/g, "").trim() &&
        parent.children().length === 0
      ) {
        parent.remove();
      }
      return;
    }
    seen.add(key);
  });

  return (root.html() || "").trim();
}

/**
 * If a hero image is shown above the article, remove the same image from the
 * start of the body so it is not rendered twice.
 */
export function stripLeadingHeroFromBody(html: string, heroUrl: string | null | undefined): string {
  if (!heroUrl?.trim()) return html;
  const heroKey = normalizeImgSrc(heroUrl);
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  const firstImg = root.find("img").first();
  if (!firstImg.length) return html;
  const src = (firstImg.attr("src") || "").trim();
  if (!src || normalizeImgSrc(src) !== heroKey) return html;

  const parent = firstImg.parent();
  firstImg.remove();
  // Remove empty wrapper div/p/figure left behind.
  if (
    parent.length &&
    parent[0] !== root[0] &&
    !parent.text().replace(/\s+/g, "").trim() &&
    parent.find("img").length === 0
  ) {
    parent.remove();
  }

  return (root.html() || "").trim();
}

const RU_MONTHS =
  "января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря";
const EN_MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december";

// City[, Region], 17 ноября 2026 года.
const RU_DATELINE = new RegExp(
  `^[\\s\\u00a0]*[А-ЯЁA-Z][А-Яа-яЁёA-Za-z\\-]+(?:,\\s*[А-ЯЁA-Z][А-Яа-яЁёA-Za-z\\-]+)?,\\s*\\d{1,2}\\s+(?:${RU_MONTHS})\\s+\\d{4}\\s*г(?:ода)?\\.?\\s*`,
  "i"
);
// City[, Region], September 2, 2026— / .
const EN_DATELINE = new RegExp(
  `^[\\s\\u00a0]*[A-Z][A-Za-z.\\-]+(?:,\\s*[A-Z][A-Za-z.\\-]+)?,\\s*(?:${EN_MONTHS})\\s+\\d{1,2},\\s*\\d{4}\\s*(?:[.:\\u00a0]|[–—-])*\\s*`,
  "i"
);

function looksLikeDateline(text: string): boolean {
  const value = text.replace(/\u00a0/g, " ").trim();
  return RU_DATELINE.test(value) || EN_DATELINE.test(value);
}

function isEmptyBlockText(text: string): boolean {
  return !text.replace(/[\s\u00a0.]+/g, "").trim();
}

function stripDatelinePrefix(text: string): string {
  let next = text.replace(/\u00a0/g, " ");
  if (RU_DATELINE.test(next)) next = next.replace(RU_DATELINE, "");
  else if (EN_DATELINE.test(next)) next = next.replace(EN_DATELINE, "");
  return next.replace(/^[\s\u00a0.]+/, "");
}

/**
 * Strip press-release datelines like:
 * "Москва, Россия, 17 ноября 2026 года. "
 * "Taipei, Taiwan, September 2, 2026—"
 *
 * D-Link wraps copy in <div><b>dateline</b>…</div>, not always <p>.
 */
export function stripLeadingDateline(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  for (const node of root.children().toArray()) {
    const $block = $(node);
    const text = $block.text().replace(/\u00a0/g, " ");
    if (isEmptyBlockText(text)) continue;
    if (!looksLikeDateline(text)) break;

    const nextText = stripDatelinePrefix(text);
    if (!nextText) {
      $block.remove();
      break;
    }

    // Prefer dropping a leading <b>/<strong> dateline wrapper and keep links/markup.
    let inner = ($block.html() || "").replace(/\u00a0/g, " ");
    inner = inner
      .replace(/^\s*<(strong|b)[^>]*>[\s\S]*?<\/\1>\s*[.\u00a0–—\-]*\s*/i, "")
      .replace(/^\s*[.\u00a0–—\-]+\s*/, "");

    const innerPlain = inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (innerPlain.length >= 20 && !looksLikeDateline(innerPlain)) {
      $block.html(inner);
    } else {
      $block.html(nextText);
    }
    break;
  }

  return (root.html() || "").trim();
}

/**
 * Lan Union press footers like:
 * "Подробнее об инструменте — в каталоге. Запросить прайс-лист… 8 (495) 646 13 00."
 */
function isLanUnionCtaText(text: string): boolean {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value) return false;
  if (/запросить\s+прайс/i.test(value)) return true;
  if (/уточнить\s+цену\s+и\s+сроки/i.test(value)) return true;
  if (/8\s*\(?\s*495\s*\)?\s*646\s*[-–]?\s*13\s*[-–]?\s*00/.test(value)) return true;
  if (/tel:\s*8?4956461300/i.test(value)) return true;
  if (/подробнее\b/i.test(value) && /\bв\s+каталоге\b/i.test(value) && value.length < 280) {
    return true;
  }
  return false;
}

/** Drop trailing Lan Union sales CTA paragraphs from article HTML. */
export function stripLanUnionCta(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");
  const children = root.children().toArray();

  for (let i = children.length - 1; i >= 0; i -= 1) {
    const $el = $(children[i]);
    const text = $el.text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!text) {
      $el.remove();
      continue;
    }
    if (!isLanUnionCtaText(text) && !isLanUnionCtaText($el.html() || "")) break;
    $el.remove();
  }

  return (root.html() || "").trim();
}

export function cleanArticleBody(
  html: string,
  options?: { heroUrl?: string | null }
): string {
  let out = html;
  out = stripCompanyBoilerplate(out);
  out = stripLeadingDateline(out);
  out = stripLanUnionCta(out);
  out = dedupeBodyImages(out);
  out = stripLeadingHeroFromBody(out, options?.heroUrl ?? null);
  return out.trim();
}
