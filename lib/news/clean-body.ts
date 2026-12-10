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

/**
 * Kiwitech product CTAs like:
 * "Более подробную информацию можно посмотреть на странице прибора."
 */
function isKiwitechProductCtaText(text: string): boolean {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value || value.length > 220) return false;
  // Avoid \\w — it is ASCII-only and misses Cyrillic endings.
  if (
    /подробн[а-яё]*\s+информаци[а-яё]*.{0,60}(страниц[а-яё]*\s+прибор|страниц[а-яё]*\s+товар|на\s+сайт)/i.test(
      value
    )
  ) {
    return true;
  }
  if (/подробнее\s+(на\s+)?страниц/i.test(value) && /прибор|товар|устройств/i.test(value)) {
    return true;
  }
  if (/^подробнее\s+на\s+странице\s+прибора\.?$/i.test(value)) return true;
  return false;
}

/** Drop Kiwitech “see product page” CTA paragraphs from article HTML. */
export function stripKiwitechProductCta(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  root.find("p, div, li").each((_, el) => {
    const $el = $(el);
    const text = $el.text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!isKiwitechProductCtaText(text)) return;
    // Only drop short CTA blocks — keep longer paragraphs that merely mention a product page.
    if ($el.children().length > 2 && text.length > 160) return;
    $el.remove();
  });

  return (root.html() || "").trim();
}

function isRelatedProductsHeading(text: string): boolean {
  const value = text.replace(/\s+/g, " ").trim();
  return /^товары\s+из\s+новости(\s+и\s+их\s+аналоги)?\.?$/i.test(value);
}

/**
 * SSD (and similar) append a product carousel after the article:
 * <h2>Товары из новости и их аналоги</h2> + .catalog-slider
 * Cut that block and everything after it.
 */
export function stripRelatedProductsBlock(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  // Drop known carousel widgets anywhere in the body.
  root.find(".catalog-slider, .js-catalog-slider, [data-entity='catalog-slider']").remove();

  const children = root.children().toArray();
  let cutAt = -1;
  for (let i = 0; i < children.length; i += 1) {
    const $el = $(children[i]);
    const text = $el.text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (isRelatedProductsHeading(text)) {
      cutAt = i;
      break;
    }
    // Heading nested one level: <div><h2>Товары…</h2></div>
    const heading = $el.find("h1, h2, h3, h4").first().text().replace(/\s+/g, " ").trim();
    if (heading && isRelatedProductsHeading(heading) && text.length < 80) {
      cutAt = i;
      break;
    }
  }

  if (cutAt >= 0) {
    for (let i = cutAt; i < children.length; i += 1) {
      $(children[i]).remove();
    }
  }

  // Trailing empty spacers left after the cut.
  for (const node of root.children().toArray().reverse()) {
    const $el = $(node);
    const text = $el.text().replace(/\u00a0/g, " ").replace(/\s+/g, "").trim();
    const tag = ((node as { tagName?: string }).tagName || "").toLowerCase();
    if (!text && (tag === "br" || tag === "div" || tag === "p" || $el.find("img,video,iframe,ul,ol,table").length === 0)) {
      $el.remove();
      continue;
    }
    break;
  }

  return (root.html() || "").trim();
}

/**
 * Flatten manufacturer layout widgets into plain content.
 * Prefer running while source `class` attrs still exist (before sanitize).
 */
export function unwrapPartnerChrome(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  // Drop empty hero shells / meta chips / share / video buttons.
  root
    .find(
      ".detail-image, .top-meta, .chip, .lu-article-meta, .lu-article-share, .video__btn, .share, .social, .breadcrumb"
    )
    .remove();

  // Product carousels (SSD) — also cut by heading later.
  root.find(".catalog-slider, .js-catalog-slider").remove();

  // Lan Union product cards → keep a plain text link when possible.
  root.find(".lu-pcard, a.lu-pcard").each((_, el) => {
    const $el = $(el);
    const href = ($el.attr("href") || $el.find("a").first().attr("href") || "").trim();
    const label =
      $el.find(".lu-pcard__sku, .lu-pcard__title, .lu-pcard__name").first().text().replace(/\s+/g, " ").trim() ||
      $el.text().replace(/\s+/g, " ").trim() ||
      href;
    if (href && label) {
      $el.replaceWith(`<p><a href="${href}">${label}</a></p>`);
    } else {
      $el.replaceWith($el.contents());
    }
  });

  // Sliders → keep images in document order.
  root.find(".slider, .slides, .swiper, .swiper-wrapper").each((_, el) => {
    const $el = $(el);
    const imgs = $el.find("img").toArray();
    if (!imgs.length) {
      $el.replaceWith($el.contents());
      return;
    }
    const parts = imgs.map((img) => $.html(img) || "").join("");
    $el.replaceWith(parts);
  });

  // Intro / content wrappers → unwrap children.
  root.find(".introtext, .detail-block, .item-content, .entry-section").each((_, el) => {
    const $el = $(el);
    $el.replaceWith($el.contents());
  });

  // Drop empty spacers repeatedly.
  for (let pass = 0; pass < 4; pass += 1) {
    let removed = 0;
    root.find("div, span, p, figure").each((_, el) => {
      const $el = $(el);
      const text = $el.text().replace(/[\s\u00a0]+/g, "").trim();
      const hasMedia = $el.find("img, video, iframe, table, ul, ol, a").length > 0;
      if (!text && !hasMedia) {
        $el.remove();
        removed += 1;
      }
    });
    root.find("br").each((_, el) => {
      const next = $(el).next();
      if (!next.length || next.is("br")) {
        $(el).remove();
        removed += 1;
      }
    });
    if (!removed) break;
  }

  return (root.html() || "").trim();
}

/** Collapse nested empty wrappers left after attr stripping. */
export function collapseEmptyWrappers(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  for (let pass = 0; pass < 5; pass += 1) {
    let removed = 0;
    root.find("div, span").each((_, el) => {
      const $el = $(el);
      const text = $el.text().replace(/[\s\u00a0]+/g, "").trim();
      const kids = $el.children().toArray();
      const hasMedia = $el.find("img, video, table, ul, ol").length > 0;
      if (!text && !hasMedia && kids.length === 0) {
        $el.remove();
        removed += 1;
        return;
      }
      // Keep intentional scroll wrappers around news kit tables.
      if ($el.hasClass("news-table-scroll")) return;

      // Single-child div/span that only wraps block content → unwrap.
      if (kids.length === 1 && !hasMedia) {
        const childTag = ((kids[0] as { tagName?: string }).tagName || "").toLowerCase();
        if (/^(p|h[1-6]|ul|ol|table|blockquote|figure|div)$/.test(childTag)) {
          $el.replaceWith($el.contents());
          removed += 1;
        }
      }
    });
    if (!removed) break;
  }

  return (root.html() || "").trim();
}

const OPTION_CODE_RE =
  /((?:KIWI|DIS|DXS|DGS|DES|LYU|ЛЮ)[-A-Za-zА-Яа-яЁё0-9./]*\.\d+)\s+/gi;

function parseKitOptions(text: string): {
  intro: string;
  options: { code: string; label: string }[];
} {
  const value = text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const matches = [...value.matchAll(OPTION_CODE_RE)];
  if (matches.length === 0) return { intro: value, options: [] };

  const options: { code: string; label: string }[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const code = match[1];
    const start = (match.index || 0) + match[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index || value.length : value.length;
    const label = value.slice(start, end).trim();
    if (label) options.push({ code, label });
  }

  const firstIdx = matches[0].index || 0;
  const intro = value.slice(0, firstIdx).trim();
  return { intro, options };
}

/**
 * Turn Kiwitech-style kit tables (name | wall of option codes) into
 * label + intro + <ul> so the article can style them cleanly.
 */
export function formatNewsOptionTables(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  // Section labels like "Пакеты опций анализатор KIWI-3130"
  root.find("p, div").each((_, el) => {
    const $el = $(el);
    if ($el.is("div.news-table-scroll") || $el.closest("table").length) return;
    const text = $el.text().replace(/\s+/g, " ").trim();
    if (
      /^пакеты\s+опций(\s|$)/i.test(text) &&
      text.length < 120 &&
      $el.find("table,ul,ol,img").length === 0
    ) {
      $el.replaceWith(`<h3>${text}</h3>`);
    }
  });

  root.find("table").each((_, table) => {
    const $table = $(table);
    const rows = $table.find("tr").toArray();
    if (rows.length === 0) return;

    let looksLikeKitTable = false;
    for (const row of rows) {
      const cells = $(row).children("td, th").toArray();
      if (cells.length !== 2) continue;
      const left = $(cells[0]).text().replace(/\s+/g, " ").trim();
      const right = $(cells[1]).text().replace(/\s+/g, " ").trim();
      if (/KIT\s*\d/i.test(left) || (/\.\d+\s+\S+/.test(right) && /комплект/i.test(right))) {
        looksLikeKitTable = true;
        break;
      }
    }
    if (!looksLikeKitTable) return;

    for (const row of rows) {
      const cells = $(row).children("td, th").toArray();
      if (cells.length !== 2) continue;

      const $left = $(cells[0]);
      const leftText = $left.text().replace(/\s+/g, " ").trim();
      if (leftText) $left.html(`<strong>${leftText}</strong>`);

      const $right = $(cells[1]);
      // Already formatted with multiple option rows — leave as is.
      if ($right.find("ul.news-opt-list > li").length > 1) continue;

      const { intro, options } = parseKitOptions($right.text());
      if (options.length === 0) {
        if (!$right.find("p").length && intro) $right.html(`<p>${intro}</p>`);
        continue;
      }

      const items = options
        .map(
          (opt) =>
            `<li><span class="news-opt-code">${opt.code}</span> ${opt.label}</li>`
        )
        .join("");
      $right.html(
        `${intro ? `<p>${intro}</p>` : ""}<ul class="news-opt-list">${items}</ul>`
      );
    }

    $table.addClass("news-kit-table");
    if (!$table.parent().hasClass("news-table-scroll")) {
      $table.wrap('<div class="news-table-scroll"></div>');
    }
  });

  return (root.html() || "").trim();
}

/** Wrap a leading bare-text lead (common after Kiwitech intro extract) in <p>. */
export function wrapLeadingBareText(html: string): string {
  const value = html.trim();
  if (!value) return value;
  if (/^</.test(value)) return value;
  const idx = value.search(/<(p|div|h[1-6]|ul|ol|table|figure|blockquote)\b/i);
  if (idx < 0) {
    return `<p>${value}</p>`;
  }
  if (idx === 0) return value;
  const lead = value.slice(0, idx).trim();
  const rest = value.slice(idx).trim();
  if (!lead) return rest;
  return `<p>${lead}</p>\n${rest}`;
}

/** Drop short SKU/caption paragraphs that hang under product photos (e.g. «ЛЮ-НПР-МТ»). */
export function stripOrphanCaptions(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");
  const children = root.children().toArray();

  for (let i = 0; i < children.length; i += 1) {
    const $el = $(children[i]);
    const tag = ((children[i] as { tagName?: string }).tagName || "").toLowerCase();
    if (tag !== "p" && tag !== "div") continue;

    const text = $el.text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!text || text.length > 48) continue;
    if ($el.find("img, video, table, ul, ol").length > 0) continue;

    const onlyLinkOrSku =
      $el.find("a").length <= 1 &&
      /^[A-ZА-ЯЁ0-9][A-ZА-ЯЁa-zа-яё0-9./_-]{2,40}$/u.test(text);

    const prev = i > 0 ? $(children[i - 1]) : null;
    const prevHasImg = Boolean(prev && prev.find("img").length > 0);
    const selfIsImgCaption =
      onlyLinkOrSku && (prevHasImg || /^(лю|lyu|kiwi|dis)-/i.test(text));

    if (selfIsImgCaption) $el.remove();
  }

  return (root.html() || "").trim();
}

/** Unwrap lone images from <p> and tidy nbsp padding in text nodes. */
export function normalizeNewsFigures(html: string): string {
  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");

  root.find("p").each((_, el) => {
    const $el = $(el);
    const kids = $el.contents().toArray().filter((node) => {
      if (node.type === "text") {
        return Boolean($(node).text().replace(/[\s\u00a0]+/g, "").length);
      }
      return true;
    });
    if (kids.length === 1 && (kids[0] as { tagName?: string }).tagName?.toLowerCase() === "img") {
      $el.replaceWith($el.contents());
    }
  });

  root.find("p, li").each((_, el) => {
    const $el = $(el);
    let inner = $el.html() || "";
    const next = inner
      .replace(/^(\s|&nbsp;|\u00a0)+/i, "")
      .replace(/(\s|&nbsp;|\u00a0)+$/i, "");
    if (next !== inner) $el.html(next);
  });

  return (root.html() || "").trim();
}

/**
 * Kiwitech (and similar) often put the headline inside the lead sentence:
 * title = "…аппарат KIWI-6400", body = "со сведением оптических волокон…"
 * After a hero image the orphan continuation reads broken — prepend the title.
 */
export function prependNewsTitleLead(
  html: string,
  title: string | null | undefined
): string {
  const headline = (title || "").replace(/\s+/g, " ").trim();
  if (!headline || !html?.trim()) return html;

  const $ = cheerio.load(`<div id="teling-clean">${html}</div>`);
  const root = $("#teling-clean");
  const first = root.children().first();
  if (!first.length) return html;

  const firstText = first.text().replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  if (!firstText) return html;

  const headlineLead = headline.slice(0, Math.min(48, headline.length)).toLowerCase();
  if (firstText.toLowerCase().startsWith(headlineLead)) return html;

  // Continuation of the headline: starts lowercase / mid-phrase.
  const startsLower = /^[a-zà-öø-ÿа-яё]/.test(firstText);
  if (!startsLower) return html;

  const tag = ((first[0] as { tagName?: string }).tagName || "").toLowerCase();
  if (tag === "p" || tag === "div") {
    const inner = (first.html() || "").replace(/^(\s|&nbsp;|\u00a0)+/i, "");
    first.html(`${headline} ${inner}`);
  } else {
    root.prepend(`<p>${headline} ${firstText}</p>`);
    first.remove();
  }

  return (root.html() || "").trim();
}

export function cleanArticleBody(
  html: string,
  options?: { heroUrl?: string | null; title?: string | null }
): string {
  let out = html;
  out = unwrapPartnerChrome(out);
  out = stripCompanyBoilerplate(out);
  out = stripLeadingDateline(out);
  out = stripLanUnionCta(out);
  out = stripKiwitechProductCta(out);
  out = stripRelatedProductsBlock(out);
  out = stripOrphanCaptions(out);
  out = normalizeNewsFigures(out);
  out = collapseEmptyWrappers(out);
  out = wrapLeadingBareText(out);
  out = prependNewsTitleLead(out, options?.title ?? null);
  out = formatNewsOptionTables(out);
  out = dedupeBodyImages(out);
  out = stripLeadingHeroFromBody(out, options?.heroUrl ?? null);
  return out.trim();
}
