import * as cheerio from "cheerio";

/** Prefer a clean Latin/model token from messy articuls. */
export function cleanExfoModel(articul: string, name = ""): string {
  const blob = `${articul} ${name}`;
  const m = blob.match(
    /\b((?:FTBX?|MAX|FIP|FOT|FPM|PPM|FLS|FVA|LFD|EUI|FOAS?|GP|LTB|AXS|PXM|LXM|CTP\s*10|OSICS|T100S(?:-HP)?|PX-?1(?:-PRO)?|OX1|FTB-?DUO)-[A-Z0-9]+(?:-[A-Z0-9]+)*|(?:CTP10|OSICS|OX1|PX1(?:-PRO)?|PPM1|PXM|LXM|FTB-?DUO))\b/i,
  );
  if (m?.[1]) {
    return m[1].replace(/\s+/g, "-").replace(/-+/g, "-").toUpperCase();
  }
  // Trailing Latin model inside Cyrillic articul: …-FOT-5200 / …-LTB-12
  const tail = blob.match(
    /(?:^|[^A-Z0-9])((?:FOT|FPM|FLS|FVA|LFD|LTB|MAX|FTB|FTBX|FIP|PPM|EUI|FOA|FOAS|GP|CTP)-?[A-Z0-9-]{2,})\s*$/i,
  );
  if (tail?.[1]) {
    return tail[1].replace(/\s+/g, "-").replace(/-+/g, "-").toUpperCase();
  }
  return String(articul || "")
    .replace(/^EXFO-?/i, "")
    .replace(/_/g, "-")
    .trim();
}

/** True when the display name is basically just the model / articul. */
export function isBareExfoName(name: string, articul: string): boolean {
  const n = String(name || "").replace(/\s+/g, " ").trim();
  if (!n) return true;
  const withoutBrand = n.replace(/^EXFO\s+/i, "").trim();
  // Real Russian product wording (2+ tokens) is never "bare".
  if (/[а-яё]{4,}/i.test(withoutBrand) && withoutBrand.split(/\s+/).length >= 2) {
    return false;
  }
  if (/^EXFO\s+[A-Z0-9._/-]+$/i.test(n)) return true;
  const art = String(articul || "")
    .replace(/^EXFO-?/i, "")
    .replace(/[\s_-]+/g, "")
    .toUpperCase();
  const compact = withoutBrand.replace(/[\s_-]+/g, "").toUpperCase();
  if (art && compact === art && !/[а-яё]/i.test(withoutBrand)) return true;
  return false;
}

/**
 * Build a human title when the catalog only stored "EXFO FPM-300".
 */
export function improveExfoDisplayName(
  name: string,
  articul: string,
  sectionName = "",
): string {
  const current = String(name || "").replace(/\s+/g, " ").trim();
  // Undo previous bad pass: "Рефлектометры оптические EXFO ЛАБОРАТОРНАЯ-…"
  const section = String(sectionName || "").replace(/\s+/g, " ").trim();
  const spoiled =
    (section &&
      current.toLowerCase().startsWith(section.toLowerCase() + " exfo ") &&
      /[А-ЯЁ]{4,}/.test(current)) ||
    // "… EXFO LFD-202-ДЕТЕКТОР-АКТИВНОГО-…" / truncated "EXFO LTB-"
    /EXFO\s+[A-Z0-9.-]+-[А-ЯЁ]/i.test(current) ||
    /EXFO\s+[A-Z]{2,}-$/i.test(current) ||
    /^EXFO\s+[A-Z]{2,}-$/i.test(current);

  const model = cleanExfoModel(articul, current);
  if (!spoiled && !isBareExfoName(current, articul)) return current;
  const rules: Array<[RegExp, string]> = [
    [/^FOT-5200/i, "Анализатор CWDM"],
    [/^FOT-5205/i, "Анализатор DWDM"],
    [/^FPM-\d/i, "Измеритель оптической мощности"],
    [/^PPM-\d/i, "Измеритель оптической мощности PON"],
    [/^PX-?1/i, "Измеритель оптической мощности"],
    [/^MPC-\d/i, "Измеритель оптической мощности"],
    [/^FLS-\d/i, "Источник оптического излучения"],
    [/^FOT-\d/i, "Оптический тестер"],
    [/^FVA-/i, "Перестраиваемый оптический аттенюатор"],
    [/^LFD-\d/i, "Детектор активного волокна"],
    [/^EUI-\d/i, "Оптический адаптер"],
    [/^FOAS-/i, "Адаптер для измерителя мощности"],
    [/^FOA-/i, "Адаптер для измерителя мощности"],
    [/^GP-10-/i, "Сумка"],
    [/^GP-\d/i, "Батарея"],
    [/^FTBX-5\d{3}/i, "Модуль анализатора оптического спектра"],
    [/^FTBX-8\d{3}/i, "Модуль анализатора транспортных сетей"],
    [/^FTBX-91\d{2}/i, "Оптический переключатель"],
    [/^FTBX-96\d{2}/i, "Оптический делитель"],
    [/^FTBX-1750/i, "Измеритель оптической мощности"],
    [/^FTBX-2150/i, "Источник оптического излучения"],
    [/^LTB-\d/i, "Модульная лабораторная платформа"],
    [/^CTP10/i, "Модульная платформа"],
    [/^OSICS/i, "Модульная платформа"],
    [/^T100S/i, "Перестраиваемый источник излучения"],
  ];

  for (const [re, title] of rules) {
    if (re.test(model)) return `${title} EXFO ${model}`;
  }

  // Recover Cyrillic title hidden inside articul: АНАЛИЗАТОР-CWDM-…-FOT-5200
  const cyr = String(articul || "").match(
    /^EXFO-?([А-ЯЁ][А-ЯЁ0-9\-–—]+?)(?:-([A-Z]{2,}[A-Z0-9\-]*))?$/i,
  );
  if (cyr?.[1]) {
    const words = cyr[1].replace(/[-–—]+/g, " ").replace(/\s+/g, " ").trim();
    const latinTail = cyr[2] || model;
    if (words && latinTail && !/^ЛАБОРАТОРН/i.test(words)) {
      return `EXFO ${words} ${latinTail}`.replace(/\s+/g, " ").trim();
    }
    if (/лабораторн/i.test(words) && /LTB-\d/i.test(model)) {
      return `Модульная лабораторная платформа EXFO ${model.match(/LTB-\d+/i)?.[0] || model}`;
    }
    if (/модульн/i.test(words) && /CTP10|OSICS/i.test(model)) {
      return `Модульная платформа EXFO ${model.match(/CTP10|OSICS/i)?.[0] || model}`;
    }
  }

  return `EXFO ${model}`;
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : _;
    });
}

function isStubDescription(plain: string): boolean {
  const t = plain.replace(/\s+/g, " ").trim();
  if (!t) return true;
  if (t.length < 50) return true;
  // CTA-only pages: "Подробное описание (в формате PDF)" without real body copy.
  // Do not treat real prose that merely ends with that CTA as a stub.
  const withoutPdfCta = t
    .replace(/подробное описание\s*(?:\([^)]*\))?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/подробное описание/i.test(t) && withoutPdfCta.length < 50) return true;
  if (
    /^измеритель мощности\b/i.test(t) &&
    !/портативн|полев|лабораторн|волокон|оптическ\w+\s+мощност/i.test(t)
  ) {
    return true;
  }
  return false;
}

/**
 * Flatten exforus nested table/layout HTML into clean semantic blocks.
 * Removes the left-column table chrome that breaks product-page typography.
 */
export function sanitizeExfoDescriptionHtml(html: string): string {
  const raw = String(html || "").trim();
  if (!raw) return "";

  const $ = cheerio.load(`<div id="exfo-root">${raw}</div>`, false);
  const root = $("#exfo-root");
  root.find("script, style, iframe, noscript").remove();

  root.find("table").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (!text || text.length < 8) $(el).remove();
  });

  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    // Innermost tables first — flattening parents before children duplicates prose.
    root.find("table").each((_, el) => {
      const $table = $(el);
      if ($table.find("table").length) return;
      const cells = $table.find("td, th");
      if (cells.length === 1) {
        $table.replaceWith(cells.first().html() || "");
        changed = true;
        return;
      }
      const chunks: string[] = [];
      const directRows = $table.children("tbody").length
        ? $table.children("tbody").children("tr")
        : $table.children("tr");
      directRows.each((__, tr) => {
        const rowText = $(tr)
          .children("td, th")
          .map((___, td) => $(td).text().replace(/\s+/g, " ").trim())
          .get()
          .filter(Boolean)
          .join(" — ");
        if (rowText) chunks.push(`<p>${rowText}</p>`);
      });
      if (chunks.length) {
        $table.replaceWith(chunks.join(""));
        changed = true;
      } else {
        $table.remove();
        changed = true;
      }
    });
    if (!changed) break;
  }

  root.find("*").each((_, el) => {
    const attribs = ("attribs" in el ? (el.attribs as Record<string, string>) : {}) || {};
    for (const name of Object.keys(attribs)) {
      if (
        name === "class" ||
        name === "style" ||
        name === "align" ||
        name === "width" ||
        name === "height" ||
        name === "cellpadding" ||
        name === "cellspacing" ||
        name === "border" ||
        name === "bgcolor" ||
        name === "itemprop" ||
        name.startsWith("on") ||
        name.startsWith("data-")
      ) {
        $(el).removeAttr(name);
      }
    }
  });

  // Innermost first — unwrapping parents before children drops marketing prose.
  for (let pass = 0; pass < 16; pass++) {
    let changed = false;
    root.find("div, span, font, center").each((_, el) => {
      const $el = $(el);
      if ($el.find("div, span, font, center").length) return;
      const htmlInner = ($el.html() || "").trim();
      if (!htmlInner) {
        $el.remove();
        changed = true;
        return;
      }
      if (/<(p|ul|ol|h[1-6]|table)\b/i.test(htmlInner)) {
        $el.replaceWith(htmlInner);
        changed = true;
        return;
      }
      const text = $el.text().replace(/\s+/g, " ").trim();
      if (!text) {
        $el.remove();
        changed = true;
        return;
      }
      $el.replaceWith(`<p>${htmlInner}</p>`);
      changed = true;
    });
    if (!changed) break;
  }

  root.find("h1, h2, h3, h4, h5, h6").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (!text || /^описание$/i.test(text)) {
      $(el).remove();
      return;
    }
    $(el).replaceWith(`<p><strong>${text}</strong></p>`);
  });

  let out = (root.html() || "").trim();
  out = decodeBasicEntities(out)
    .replace(/<br\s*\/?>/gi, "</p><p>")
    .replace(/<\/?font[^>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  const $2 = cheerio.load(`<div id="exfo-root">${out}</div>`, false);
  const root2 = $2("#exfo-root");
  if (!root2.find("p").length) {
    const text = root2.text().replace(/\s+/g, " ").trim();
    if (!text || isStubDescription(text)) return "";
    return `<p>${text}</p>`;
  }

  root2.find("p").each((_, el) => {
    let text = $2(el).text().replace(/\s+/g, " ").trim();
    if (!text) {
      $2(el).remove();
      return;
    }
    text = text
      .replace(/\s*подробное описание\s*(?:\([^)]*\))?\s*$/i, "")
      .trim();
    // Keep marketing prose; mashed «Характеристики…» lists go to chars via extractors.
    if (/характеристики/i.test(text) && text.length > 40) {
      const before = text.split(/характеристики/i)[0]?.trim() || "";
      if (before.length >= 50) text = before;
    }
    if (!text || (/^подробное описание\b/i.test(text) && text.length < 80)) {
      $2(el).remove();
      return;
    }
    if (/^(подробности|описание|характеристики|документы|комплектация)$/i.test(text)) {
      $2(el).remove();
      return;
    }
    if (text !== $2(el).text().replace(/\s+/g, " ").trim()) {
      $2(el).text(text);
    }
  });

  const paras = root2
    .find("p")
    .map((_, el) => $2(el).text().replace(/\s+/g, " ").trim())
    .get()
    .filter(Boolean);
  const unique: string[] = [];
  const seenParas = new Set<string>();
  for (const para of paras) {
    const key = para.toLowerCase();
    if (seenParas.has(key)) continue;
    // Drop near-duplicates: prefix/suffix/contained copies from nested table chrome.
    const relatedIdx = unique.findIndex((u) => {
      const uk = u.toLowerCase();
      if (uk.startsWith(key) || key.startsWith(uk)) return true;
      if (key.length >= 80 && uk.includes(key)) return true;
      if (uk.length >= 80 && key.includes(uk)) return true;
      return false;
    });
    if (relatedIdx >= 0) {
      if (para.length > unique[relatedIdx]!.length) {
        seenParas.delete(unique[relatedIdx]!.toLowerCase());
        unique[relatedIdx] = para;
        seenParas.add(key);
      }
      continue;
    }
    // Soft near-dup: same opening (FOAS/FOA scraped twice with different tails).
    const head = key.slice(0, 56);
    if (head.length >= 40) {
      const softIdx = unique.findIndex((u) => u.toLowerCase().startsWith(head));
      if (softIdx >= 0) {
        if (para.length > unique[softIdx]!.length) {
          seenParas.delete(unique[softIdx]!.toLowerCase());
          unique[softIdx] = para;
          seenParas.add(key);
        }
        continue;
      }
    }
    seenParas.add(key);
    unique.push(para);
  }
  // Rejoin accidental splits: "... OTDR,</p><p>дисплеем MAX-FIP..."
  const merged: string[] = [];
  for (const para of unique) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      /[,:;]$/.test(prev.trim()) &&
      /^[a-zа-яё]/.test(para.trim())
    ) {
      merged[merged.length - 1] = `${prev} ${para}`.replace(/\s+/g, " ").trim();
      continue;
    }
    merged.push(para);
  }
  if (!merged.length) return "";
  const joined = merged.join(" ");
  if (isStubDescription(joined)) return "";
  return merged.map((p) => `<p>${p}</p>`).join("\n");
}

/** Family model without SM/QUAD config: MAX-720C-SM1-XX → MAX-720C. */
export function otdrFamilyModel(articul: string, name = ""): string {
  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw
    .replace(/-Q\d+-QUAD(?:-XX)?$/i, "")
    .replace(/-SM\d+(?:-EI)?(?:-EUI-\d+)?(?:-XX)?$/i, "")
    .replace(/-XX$/i, "");
  if (/^FTB-?LITE/i.test(stripped)) {
    return stripped.replace(/^FTB-LITE/i, "FTB-LITE");
  }
  if (/^AXS-\d+/i.test(stripped)) {
    return stripped.match(/^AXS-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  return stripped;
}

/** Catalog title: «Оптический рефлектометр EXFO MAX-715D». */
export function formatExfoOtdrDisplayName(articul: string, name = ""): string {
  const family = otdrFamilyModel(articul, name);
  if (/^FTB-?LITE/i.test(family)) {
    const pretty = family.replace(/^FTB-LITE-?/i, "FTB Lite ");
    return `Оптический рефлектометр EXFO ${pretty}`.replace(/\s+/g, " ").trim();
  }
  if (/^AXS-/i.test(family)) {
    return `Оптический рефлектометр EXFO ${family}`;
  }
  return `Оптический рефлектометр EXFO ${family}`;
}

/**
 * Family model for optical testers (section 490):
 * MAX-945-SM1 / MAX-945-ICERT-Q1-QUAD → MAX-945; EXFO-FOT-300 → FOT-300.
 */
export function testerFamilyModel(articul: string, name = ""): string {
  const blob = `${articul} ${name}`;
  if (/fiberbasix/i.test(blob)) return "FIBERBASIX-50";
  if (/\bOX1\b/i.test(blob)) return "OX1";

  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw
    .replace(/^EXFO-/i, "")
    .replace(/-ICERT(?:-Q\d+-QUAD)?$/i, "")
    .replace(/-Q\d+-QUAD(?:-XX)?$/i, "")
    .replace(/-SM\d+(?:-EI)?(?:-EUI-\d+)?(?:-XX)?$/i, "")
    .replace(/-XX$/i, "");

  if (/^FOT-\d/i.test(stripped)) return stripped.match(/^FOT-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  if (/^MAX-\d/i.test(stripped)) return stripped.match(/^MAX-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  return stripped;
}

/** Catalog title for testers: «Оптический тестер EXFO MAX-945». */
export function formatExfoTesterDisplayName(articul: string, name = ""): string {
  const family = testerFamilyModel(articul, name);
  if (family === "FIBERBASIX-50") {
    return "Набор портативных тестеров EXFO FiberBasix 50";
  }
  if (family === "OX1") {
    return "Оптический мультиметр EXFO OX1";
  }
  return `Оптический тестер EXFO ${family}`;
}

/**
 * Family model for optical power meters (section 491):
 * PX1-PRO / PX1-H → PX1; PPM-352C-VFL / PPM-352C-XX → PPM-350C; EXFO-FPM-300 → FPM-300.
 */
export function powerMeterFamilyModel(articul: string, name = ""): string {
  const blob = `${articul} ${name}`;
  if (/\bPX-?1\b/i.test(blob) || /Optical Power Expert/i.test(blob)) return "PX1";
  if (/\bMPC-?100\b/i.test(blob)) return "MPC-100";
  if (/PPM-35[02]C/i.test(blob)) return "PPM-350C";
  if (/PPM-350D/i.test(blob)) return "PPM-350D";

  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw
    .replace(/^EXFO-/i, "")
    .replace(/-VFL$/i, "")
    .replace(/-XX$/i, "")
    .replace(/-(?:S|H)(?:-PRO)?$/i, "")
    .replace(/-PRO(?:-[SH])?$/i, "");

  if (/^FPM-\d/i.test(stripped)) {
    return stripped.match(/^FPM-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^PPM-\d/i.test(stripped)) {
    return stripped.match(/^PPM-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^MPC-\d/i.test(stripped)) {
    return stripped.match(/^MPC-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^PX-?1/i.test(stripped)) return "PX1";
  return stripped;
}

/** Catalog title for power meters: «Измеритель оптической мощности EXFO PX1». */
export function formatExfoPowerMeterDisplayName(articul: string, name = ""): string {
  const family = powerMeterFamilyModel(articul, name);
  if (/^PPM-/i.test(family)) {
    return `Измеритель мощности PON EXFO ${family}`;
  }
  return `Измеритель оптической мощности EXFO ${family}`;
}

/**
 * Family model for light sources / VFL (sections 492/493):
 * FLS-241-UNIV → FLS-241; FLS-300-23BL → FLS-300.
 */
export function lightSourceFamilyModel(articul: string, name = ""): string {
  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw
    .replace(/^EXFO-/i, "")
    .replace(/-UNIV$/i, "")
    .replace(/-XX$/i, "");

  const base = stripped.match(/^FLS-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  return base;
}

/** True for pocket/handheld visual fault locators (not OL sources). */
export function isExfoVflModel(family: string): boolean {
  return /^FLS-(?:14\d|17\d|19\d|24\d)/i.test(family);
}

/** Catalog title for light sources / VFL. */
export function formatExfoLightSourceDisplayName(articul: string, name = ""): string {
  const family = lightSourceFamilyModel(articul, name);
  if (/^FLS-5800/i.test(family)) {
    return `Источник для анализа дисперсии EXFO ${family}`;
  }
  if (isExfoVflModel(family)) {
    return `Визуальный локатор повреждений EXFO ${family}`;
  }
  return `Источник оптического излучения EXFO ${family}`;
}

/**
 * Family for attenuators / live-fiber detectors / inspection probes (494–496).
 * FVA-600-B → FVA-600; LFD-202E → LFD-200; LFD-300 → LFD-300B; FIP-410B-UPC → FIP-410B.
 */
export function fieldAccessoryFamilyModel(articul: string, name = ""): string {
  const blob = `${articul} ${name}`;
  if (/FVA-?600/i.test(blob)) return "FVA-600";
  if (/LFD-300/i.test(blob)) return "LFD-300B";
  if (/LFD-20[02]/i.test(blob)) return "LFD-200";

  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw
    .replace(/^EXFO-/i, "")
    .replace(/-UPC$/i, "")
    .replace(/-APC$/i, "")
    .replace(/-XX$/i, "")
    .replace(/-B$/i, "");

  if (/^FIP-\d/i.test(stripped)) {
    return stripped.match(/^FIP-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^FVA-\d/i.test(stripped)) {
    return stripped.match(/^FVA-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^LFD-\d/i.test(stripped)) {
    const m = stripped.match(/^LFD-\d+[A-Z]?/i)?.[0]?.toUpperCase() || stripped;
    if (/^LFD-300$/i.test(m)) return "LFD-300B";
    if (/^LFD-202/i.test(m)) return "LFD-200";
    return m;
  }
  return stripped;
}

/** Catalog titles for FVA / LFD / FIP. */
export function formatExfoFieldAccessoryDisplayName(articul: string, name = ""): string {
  const family = fieldAccessoryFamilyModel(articul, name);
  if (/^FVA-/i.test(family)) {
    return `Перестраиваемый оптический аттенюатор EXFO ${family}`;
  }
  if (/^LFD-/i.test(family)) {
    return `Детектор активного волокна EXFO ${family}`;
  }
  if (/^FIP-200/i.test(family) || /^FIP-210/i.test(family)) {
    return `Прибор для проверки разъемов EXFO ${family}`;
  }
  if (/^FIP-/i.test(family)) {
    return `Видеомикроскоп EXFO ${family}`;
  }
  return `EXFO ${family}`;
}

/**
 * Family for spare parts (section 685): keep full part number.
 * GP-10-072, FOA-54-B, FOAS-U25, EUI-91 stay as-is.
 */
export function sparePartFamilyModel(articul: string, name = ""): string {
  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  const stripped = raw.replace(/^EXFO-/i, "");
  if (/^GP-10-\d+/i.test(stripped)) {
    return stripped.match(/^GP-10-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^GP-\d+/i.test(stripped)) {
    return stripped.match(/^GP-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^FOAS-/i.test(stripped)) {
    return stripped.match(/^FOAS-[A-Z0-9]+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^FOA-/i.test(stripped)) {
    return stripped.match(/^FOA-[A-Z0-9-]+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^EUI-\d+/i.test(stripped)) {
    return stripped.match(/^EUI-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  return stripped;
}

/** Catalog titles for spare parts / accessories. */
export function formatExfoSparePartDisplayName(articul: string, name = ""): string {
  const family = sparePartFamilyModel(articul, name);
  if (/^GP-10-/i.test(family)) return `Сумка EXFO ${family}`;
  if (/^GP-\d/i.test(family)) return `Батарея EXFO ${family}`;
  if (/^EUI-/i.test(family)) return `Оптический адаптер EXFO ${family}`;
  if (/^FOAS-/i.test(family) || /^FOA-/i.test(family)) {
    return `Адаптер для измерителя мощности EXFO ${family}`;
  }
  return `Запасная часть EXFO ${family}`;
}

/** Enrich sparse accessory chars from free-text description. */
export function enrichSparePartCharsFromText(
  plain: string,
  existing: Array<{ name: string; value: string }> = [],
): Array<{ name: string; value: string }> {
  const items = [...existing];
  const seen = new Set(items.map((i) => i.name.toLowerCase()));
  const hasName = (re: RegExp) => items.some((i) => re.test(i.name));
  const push = (name: string, value: string) => {
    const n = name.replace(/\s+/g, " ").trim();
    const v = value.replace(/\s+/g, " ").trim();
    if (!n || !v || seen.has(n.toLowerCase())) return;
    if (n.length > 90 || v.length > 220) return;
    seen.add(n.toLowerCase());
    items.push({ name: n, value: v });
  };

  const conn = plain.match(/\((FC|SC|ST|LC|E-2000)\s*коннектор\)/i);
  if (conn) {
    push("Тип коннектора", conn[1]!.toUpperCase());
  } else if (/универсальн[а-яё]*\s+коннектор\s+для\s+ферул\s+2[,.]5/i.test(plain)) {
    push("Тип коннектора", "Универсальный 2,5 мм (FC/SC/ST)");
  }

  if (!hasName(/напряжен/i)) {
    const volt = plain.match(/напряжение\s*([\d.,]+)\s*В/i);
    if (volt) push("Напряжение", `${volt[1].replace(".", ",")} В`);
  }
  if (!hasName(/ёмкост|емкост/i)) {
    const cap = plain.match(/ёмкость\s*([\d.,]+)\s*мАч|емкость\s*([\d.,]+)\s*мАч/i);
    if (cap) push("Ёмкость", `${(cap[1] || cap[2] || "").replace(".", ",")} мАч`);
  }
  if (/Li-?ion|Li-?Polymer/i.test(plain)) {
    const chem = plain.match(/Li-?(?:ion|Polymer)/i)?.[0];
    if (chem) push("Химия", chem);
  }

  if (/полировк\w*\s+APC\s+и\s+UPC|совместим с полировкой APC и UPC/i.test(plain)) {
    push("Полировка", "APC / UPC");
  }
  if (!hasName(/назначен/i)) {
    if (/серии PX1|измерителей мощности серии PX1/i.test(plain)) {
      push("Назначение", "Адаптер для PX1");
    } else if (/рефлектометр/i.test(plain) && /EUI/i.test(plain)) {
      push("Назначение", "Адаптер для OTDR (EUI)");
    } else if (/измерител\w+\s+мощност/i.test(plain) && /FOA/i.test(plain)) {
      push("Назначение", "Адаптер для измерителя мощности");
    } else if (/сумка|переноск/i.test(plain)) {
      push("Назначение", "Сумка для переноски");
    } else if (/батаре|аккумулятор/i.test(plain)) {
      push("Назначение", "Сменная батарея");
    }
  }

  if (!hasName(/совместим/i)) {
    const models = [
      ...plain.matchAll(/[-–—]\s*((?:FLS|FOT|FPM|FVA|AXS|MAX|FIP|PX1|OTDR)[-\s]?\d+[A-Z]*)/gi),
    ]
      .map((m) => m[1]!.replace(/\s+/g, "-").toUpperCase())
      .filter((m, i, arr) => arr.indexOf(m) === i);
    if (models.length >= 2) {
      push("Совместимость", models.join(", ").slice(0, 200));
    }
  }

  return items.slice(0, 28);
}

/**
 * Family for modular platforms / plug-in modules (section 684).
 * Collapses OTDR SM/QUAD/connector suffixes; platforms to base line.
 */
export function modularFamilyModel(articul: string, name = ""): string {
  const raw = cleanExfoModel(articul, name).toUpperCase().replace(/\s+/g, "-");
  let stripped = raw.replace(/^EXFO-/i, "");

  if (/^OSICS/i.test(stripped)) return "OSICS";
  if (/^CTP-?10/i.test(stripped)) return "CTP10";
  if (/^LTB-\d+/i.test(stripped)) {
    return stripped.match(/^LTB-\d+/i)?.[0]?.toUpperCase() || stripped;
  }
  if (/^FTB-DUO/i.test(stripped) || /^FTBDUO/i.test(stripped)) return "FTB-DUO";
  if (/^FTB-1V2/i.test(stripped)) return "FTB-1V2";
  if (/^FTB-2(-PRO)?$/i.test(stripped) || /^FTB-2-PRO/i.test(stripped)) return "FTB-2";
  if (/^FTB-4/i.test(stripped)) return "FTB-4";
  if (/^FTB-500/i.test(stripped)) return "FTB-500";

  // Legacy FTB-7xxx OTDR modules.
  if (/^FTB-7400E/i.test(stripped)) return "FTB-7400E";
  if (/^FTB-7600E/i.test(stripped)) return "FTB-7600E";
  if (/^FTB-5700/i.test(stripped)) return "FTB-5700";
  if (/^FTB-5600/i.test(stripped)) return "FTB-5600";

  // FTBx modules: strip SM/QUAD/connector/option suffixes.
  if (/^FTBX-/i.test(stripped)) {
    stripped = stripped
      .replace(/-Q1-QUAD$/i, "")
      .replace(/-Q1$/i, "")
      .replace(/-SM\d+(?:-[A-Z0-9]+)*$/i, "")
      .replace(/-EI(?:-[A-Z0-9]+)*$/i, "")
      .replace(/-EUI-\d+$/i, "")
      .replace(/-XX$/i, "")
      .replace(/-DWC$/i, "")
      .replace(/-CWDM$/i, "")
      .replace(/-DWOCC$/i, "");
    // Transport family already unique; keep FTBX-8870 (covers 8880 naming).
    const m = stripped.match(/^FTBX-[A-Z0-9]+/i);
    return m?.[0]?.toUpperCase() || stripped;
  }

  return stripped;
}

/** Kind facet for filters / compatible-links subtitle. */
export function modularKind(name: string, articul: string): string {
  const family = modularFamilyModel(articul, name);
  const blob = `${name} ${articul} ${family}`.toLowerCase();
  if (
    /платформ|\bftb-1v2\b|\bftb-2\b|\bftb-4\b|\bftb-500\b|\bftb.?duo\b|\bltb-|\bosics|\bctp10/.test(
      blob,
    ) ||
    /^(FTB-1V2|FTB-2|FTB-4|FTB-500|FTB-DUO|LTB-\d+|OSICS|CTP10)$/i.test(family)
  ) {
    return "Платформа";
  }
  if (
    /переключател|(?:^|[^а-яёa-z0-9])делитель(?:[^а-яёa-z0-9]|$)|\bftbx-91|\bftbx-96/.test(
      blob,
    )
  ) {
    return "Оптический коммутатор";
  }
  if (/измерител.*мощн|power.?meter|\bftbx-1750/.test(blob)) {
    return "Модуль измерителя мощности";
  }
  if ((/источник|\bftbx-2150/.test(blob)) && !/видимого|vfl/.test(blob)) {
    return "Модуль источника излучения";
  }
  if (/спектр|дисперс|osa|\bftbx-5\d{3}|\bftb-5\d{3}|\bftbx-570\b/.test(blob)) {
    return "Модуль анализатора";
  }
  if (/транспорт|power blazer|\bftbx-8\d{3}/.test(blob)) {
    return "Модуль анализатора транспорта";
  }
  if (/рефлект|otdr|\bftbx-7|\bftb-7/.test(blob) || /модул/.test(blob)) {
    return "Модуль OTDR";
  }
  return "Прочее";
}

export function isExfoModularPlatform(articul: string, name = ""): boolean {
  return modularKind(name, articul) === "Платформа";
}

/** Catalog titles for modular platforms / modules. */
export function formatExfoModularDisplayName(articul: string, name = ""): string {
  const family = modularFamilyModel(articul, name);
  const pretty = family
    .replace(/^FTBX-/i, "FTBx-")
    .replace(/^FTB-1V2$/i, "FTB-1v2")
    .replace(/^FTB-4$/i, "FTB-4 Pro");

  if (/^(FTB-1V2|FTB-2|FTB-4|FTB-500|FTB-DUO|OSICS|CTP10)$/i.test(family)) {
    if (/^FTB-DUO$/i.test(family)) return "Модульная платформа EXFO FTB Duo";
    return `Модульная платформа EXFO ${pretty}`;
  }
  if (/^LTB-/i.test(family)) {
    return `Модульная лабораторная платформа EXFO ${pretty}`;
  }
  if (/^FTBX-7|^FTB-7[2-6]/i.test(family)) {
    return `Модуль оптического рефлектометра EXFO ${pretty}`;
  }
  if (/^FTBX-5\d{3}|^FTBX-570$|^FTB-5600$|^FTB-5700$/i.test(family)) {
    if (/^FTB-5600$/i.test(family)) {
      return `Модуль анализатора PMD EXFO ${pretty}`;
    }
    if (/^FTBX-570$|^FTB-5700$/i.test(family)) {
      return `Модуль анализатора дисперсии EXFO ${pretty}`;
    }
    return `Модуль анализатора оптического спектра EXFO ${pretty}`;
  }
  if (/^FTBX-8/i.test(family)) {
    return `Модуль анализатора транспортных сетей EXFO ${pretty}`;
  }
  if (/^FTBX-91/i.test(family)) {
    return `Оптический переключатель EXFO ${pretty}`;
  }
  if (/^FTBX-96/i.test(family)) {
    return `Оптический делитель EXFO ${pretty}`;
  }
  if (/^FTBX-1750$/i.test(family)) {
    return `Модуль измерителя мощности EXFO ${pretty}`;
  }
  if (/^FTBX-2150$/i.test(family)) {
    return `Модуль источника излучения EXFO ${pretty}`;
  }
  return `Модуль EXFO ${pretty}`;
}

/**
 * Platform → compatible module families (EXFO support matrix, catalog subset).
 * FTBx-1750 / 2150 intentionally omitted (not supported on current FTB).
 */
export const EXFO_PLATFORM_MODULE_COMPAT: Record<string, string[]> = {
  "FTB-DUO": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-750D",
    "FTBX-945",
    "FTBX-5235",
    "FTBX-5245",
  ],
  "FTB-1V2": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-5235",
    "FTBX-5245",
    "FTBX-8870",
    "FTBX-88200NGE",
    "FTBX-88260",
    "FTBX-9600",
  ],
  "FTB-2": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-750D",
    "FTBX-945",
    "FTB-7400E",
    "FTB-7600E",
    "FTBX-5235",
    "FTBX-5245",
    "FTBX-570",
    "FTB-5700",
    "FTBX-8870",
    "FTBX-88200NGE",
    "FTBX-88260",
    "FTBX-9600",
  ],
  "FTB-4": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-750D",
    "FTBX-945",
    "FTB-7400E",
    "FTB-7600E",
    "FTBX-5235",
    "FTBX-5245",
    "FTBX-5255",
    "FTBX-570",
    "FTB-5600",
    "FTB-5700",
    "FTBX-8870",
    "FTBX-88200NGE",
    "FTBX-88260",
    "FTBX-88400NGE",
    "FTBX-88460",
    "FTBX-88480",
    "FTBX-9150",
    "FTBX-9160",
    "FTBX-9600",
  ],
  "FTB-500": ["FTB-5600", "FTB-5700", "FTB-7400E", "FTB-7600E"],
  "LTB-8": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-5235",
    "FTBX-5245",
    "FTBX-5255",
    "FTBX-570",
    "FTBX-9150",
    "FTBX-9160",
    "FTBX-9600",
  ],
  "LTB-12": [
    "FTBX-720C",
    "FTBX-720D",
    "FTBX-730C",
    "FTBX-730D",
    "FTBX-735C",
    "FTBX-735D",
    "FTBX-740C",
    "FTBX-750C",
    "FTBX-5235",
    "FTBX-5245",
    "FTBX-5255",
    "FTBX-570",
    "FTBX-9150",
    "FTBX-9160",
    "FTBX-9600",
  ],
  OSICS: [],
};

/** Pretty model label for display (FTBx casing). */
export function formatExfoModularModelLabel(family: string): string {
  return String(family || "")
    .replace(/^FTBX-/i, "FTBx-")
    .replace(/^FTB-1V2$/i, "FTB-1v2")
    .replace(/^FTB-4$/i, "FTB-4 Pro");
}

function pushChar(
  items: Array<{ name: string; value: string }>,
  name: string,
  value: string,
  seen: Set<string>,
): void {
  const n = name.replace(/\s+/g, " ").trim();
  const v = value.replace(/\s+/g, " ").trim();
  if (!n || !v || n.length > 90 || v.length > 220) return;
  if (/^[—–\-]+$/.test(v) || /^[—–\-]+$/.test(n)) return;
  if (/#PROP_|цена|наличие|код|артикул|скачать|pdf|описание/i.test(n)) return;
  if (/#PROP_|подробное описание/i.test(v)) return;
  const key = n.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  items.push({ name: n, value: v });
}

function isModificationsTable($: cheerio.CheerioAPI, tableEl: cheerio.Element): boolean {
  const table = $(tableEl);
  const head = table.text().replace(/\s+/g, " ").trim();
  if (/доступн\w*\s+модификац/i.test(head)) return true;
  const firstRow = table.find("tr").first().text().replace(/\s+/g, " ");
  if (/модель/i.test(firstRow) && /описание/i.test(firstRow)) return true;
  let modelRows = 0;
  table.find("tr").each((_, tr) => {
    const cell = $(tr).find("td, th").first().text().replace(/\s+/g, " ").trim();
    // Real model codes are short; long first cells are layout/prose chrome.
    if (
      cell.length <= 48 &&
      /^(?:MAX|FTB|FTBX|FOT|OX1|FLS|FVA|LFD|FIP|TG|ELS|EPM|FiberBasix)[- ]/i.test(cell)
    ) {
      modelRows += 1;
    }
  });
  return modelRows >= 2;
}

/** Build «Доступные модификации» HTML from model/description pairs. */
export function buildExfoModificationsHtml(
  rows: Array<{ model: string; description: string }>,
): string {
  const body = rows
    .map((r) => {
      const model = String(r.model || "").replace(/\s+/g, " ").trim();
      const description = String(r.description || "").replace(/\s+/g, " ").trim();
      if (!model || !description) return "";
      return `<tr><td>${model}</td><td>${description}</td></tr>`;
    })
    .filter(Boolean);
  if (!body.length) return "";
  return `<p><strong>Доступные модификации</strong></p>\n<table><tbody>${body.join("")}</tbody></table>`;
}

function cleanModificationsTableHtml(
  $: cheerio.CheerioAPI,
  tableEl: cheerio.Element,
): string {
  const table = $(tableEl);
  const rows: Array<{ model: string; description: string }> = [];
  table.find("tr").each((_, tr) => {
    const cells = $(tr)
      .find("td, th")
      .map((__, td) => $(td).text().replace(/\s+/g, " ").trim())
      .get()
      .filter(Boolean);
    if (cells.length < 2) return;
    const [a, b] = cells;
    if (a.length > 48) return;
    if (/^модель$/i.test(a)) return;
    if (
      !/^(?:MAX|FTB|FTBX|FOT|OX1|FLS|FVA|LFD|FIP|TG|ELS|EPM|FiberBasix)[- ]/i.test(a) &&
      !/^модель$/i.test(a)
    ) {
      return;
    }
    rows.push({ model: a, description: b });
  });
  return buildExfoModificationsHtml(rows);
}

/**
 * Parse an exforus (or similar) product page into clean description HTML + chars.
 * Keeps the «Доступные модификации» table; flattens layout chrome.
 */
export function extractExfoOtdrContentFromHtml(pageHtml: string): {
  description: string;
  chars: Array<{ name: string; items: Array<{ name: string; value: string }> }>;
} {
  const $ = cheerio.load(pageHtml || "");
  $("script, style, iframe, noscript").remove();

  const descNode = $("#desc").first().length
    ? $("#desc").first()
    : $(".catalog-detail__previewtext").first().length
      ? $(".catalog-detail__previewtext").first()
      : $(".ordered-block").first();

  const charItems: Array<{ name: string; value: string }> = [];
  const seen = new Set<string>();

  // Side summary props + full «Характеристики» groups on exforus Aspro/Bitrix.
  $(".properties__item, .properties-group__item").each((_, el) => {
    const name =
      $(el)
        .find(
          "dt, .properties__title, .properties-group__name, .char_name",
        )
        .first()
        .text() || $(el).children().first().text();
    const value =
      $(el)
        .find(
          "dd, .properties__value, .properties-group__value, .char_value",
        )
        .first()
        .text() || $(el).children().last().text();
    pushChar(charItems, name, value, seen);
  });

  const modChunks: string[] = [];
  // Prefer full marketing copy: preview bullets + #desc body.
  const previewHtml = $(".catalog-detail__previewtext").first().html() || "";
  const descPlainForChars = descNode.length
    ? descNode.text().replace(/\s+/g, " ").trim()
    : "";
  const scope = descNode.length ? descNode : $.root();

  scope.find("table").each((_, el) => {
    const $table = $(el);
    if (isModificationsTable($, el)) {
      const html = cleanModificationsTableHtml($, el);
      if (html) modChunks.push(html);
      $table.remove();
      return;
    }

    const rows = $table.find("tr").toArray();
    let propRows = 0;
    let richRows = 0;
    for (const tr of rows) {
      const cells = $(tr).find("td, th");
      if (cells.length < 2) {
        if ($(tr).text().replace(/\s+/g, " ").trim().length > 80) richRows += 1;
        continue;
      }
      const a = $(cells[0]).text().replace(/\s+/g, " ").trim();
      const b = $(cells[1]).text().replace(/\s+/g, " ").trim();
      const innerHtml = cells
        .map((__, td) => $(td).html() || "")
        .get()
        .join("");
      if (a.length <= 90 && b.length <= 220 && !/<p|<ul|<div/i.test(innerHtml)) {
        propRows += 1;
        pushChar(charItems, a, b, seen);
      } else {
        richRows += 1;
      }
    }

    if (propRows > 0 && propRows >= richRows) {
      $table.remove();
      return;
    }

    // Layout / prose wrapper — unwrap instead of deleting marketing text.
    const chunks: string[] = [];
    $table.find("td, th").each((__, td) => {
      const htmlInner = ($(td).html() || "").trim();
      if (htmlInner) chunks.push(htmlInner);
    });
    if (chunks.length) $table.replaceWith(chunks.join("\n"));
    else $table.remove();
  });

  scope.find("dl").each((_, el) => {
    $(el)
      .find("dt")
      .each((__, dt) => {
        const dd = $(dt).next("dd");
        pushChar(charItems, $(dt).text(), dd.text(), seen);
      });
  });

  const rawDescHtml = [previewHtml, descNode.length ? descNode.html() || "" : ""]
    .filter(Boolean)
    .join("\n");
  let description = sanitizeExfoDescriptionHtml(rawDescHtml);
  if (modChunks.length) {
    const mods = modChunks.join("\n");
    if (!/доступн\w*\s+модификац/i.test(description)) {
      description = `${description}\n${mods}`.trim();
    } else {
      description = `${description}\n${mods.replace(/<p><strong>Доступные модификации<\/strong><\/p>\s*/i, "")}`.trim();
    }
  }

  const preferred = [
    /исполнение/i,
    /назначение/i,
    /длин\w*\s+волн/i,
    /динамическ\w*\s+диапазон/i,
    /мертв\w*\s+зон/i,
    /диспле|экран/i,
    /батаре|автоном/i,
    /габарит/i,
    /масса|вес/i,
    /интерфейс/i,
    /коннектор|полировк/i,
    /iolm/i,
    /vfl/i,
    /измерител\w*\s+мощност/i,
  ];
  charItems.sort((a, b) => {
    const ai = preferred.findIndex((re) => re.test(a.name));
    const bi = preferred.findIndex((re) => re.test(b.name));
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  if (charItems.length < 4) {
    const plain =
      `${$("h1").first().text()} ${descPlainForChars} ${description}`.replace(
        /<[^>]+>/g,
        " ",
      );
    pushChar(charItems, "Исполнение", "Моноблочное", seen);
    pushChar(charItems, "Назначение", "Полевое", seen);
    const screen = plain.match(/(\d+)\s*-\s*дюймов\w*\s+(?:\(\s*[\d,]+\s*см\s*\)\s+)?сенсорн/i);
    if (screen) pushChar(charItems, "Диагональ дисплея, дюймы", screen[1], seen);
    else if (/7-дюйм/i.test(plain)) pushChar(charItems, "Диагональ дисплея, дюймы", "7", seen);
    else if (/8-ми?\s*дюйм|8-дюйм/i.test(plain)) {
      pushChar(charItems, "Диагональ дисплея, дюймы", "8", seen);
    }
    const dyn = plain.match(/динамическ\w*\s+диапазон[^\d]{0,40}(\d+(?:[.,]\d+)?)\s*дБ/i);
    if (dyn) pushChar(charItems, "Динамический диапазон, дБ", dyn[1].replace(",", "."), seen);
    const dead = plain.match(/мертв\w*\s+зон\w*[^\d]{0,40}(\d+(?:[.,]\d+)?)\s*м/i);
    if (dead) pushChar(charItems, "Мёртвая зона по событиям, м", dead[1].replace(",", "."), seen);
    if (/iolm/i.test(plain)) {
      pushChar(charItems, "Поддержка iOLM", "Да (опционально)", seen);
    }
    if (/swap-?out|сменн\w+\s+разъ[её]м/i.test(plain)) {
      pushChar(charItems, "Сменный разъём Swap-Out", "Да", seen);
    }
    // FOT-style mashed «Характеристики…» without separators
    const batt = plain.match(
      /время работы в автономном режиме\s*(до\s*\d+\s*часов?|\d+\s*часов?)/i,
    );
    if (batt) pushChar(charItems, "Время работы в автономном режиме", batt[1], seen);
    const tone = plain.match(
      /(?:обнаружение тонального сигнала|генерация тоновых сигналов)\s*([\d\sГгКкГцццHz,.\/и]+?)(?=Рекомендуемый|Гарантия|перезаряжаем|память|кнопки|визуальн|$)/i,
    );
    if (tone) {
      pushChar(
        charItems,
        /генерация/i.test(tone[0] || "")
          ? "Генерация тоновых сигналов"
          : "Обнаружение тонального сигнала",
        tone[1].replace(/\s+/g, " ").trim(),
        seen,
      );
    }
    const cal = plain.match(
      /рекомендуемый интервал между калибровками\s*[-–—:]?\s*(\d+\s*года?|\d+\s*лет)/i,
    );
    if (cal) pushChar(charItems, "Интервал калибровки", cal[1], seen);
    const warranty = plain.match(/гарантия\s*[-–—:]?\s*(\d+\s*года?|\d+\s*лет)/i);
    if (warranty) pushChar(charItems, "Гарантия", warranty[1], seen);
    if (/автоматическ\w+\s+учет реперных значений/i.test(plain)) {
      pushChar(charItems, "Автоматический учёт реперных значений", "Да", seen);
    }
    const waves = plain.match(/(\d+)\s*калиброванн\w*\s+длин\w*\s+волн/i);
    if (waves) pushChar(charItems, "Калиброванных длин волн", waves[1], seen);
    const mem = plain.match(/память на\s*(\d+)\s*измерений/i);
    if (mem) pushChar(charItems, "Память измерений", mem[1], seen);
    if (/USB/i.test(plain)) pushChar(charItems, "Интерфейс", "USB", seen);
    if (/визуальн\w+\s+детектор повреждений|VFL/i.test(plain)) {
      pushChar(charItems, "VFL", "Опционально (650 нм)", seen);
    }
    if (/перезаряжаемые батареи/i.test(plain)) {
      pushChar(charItems, "Питание", "Перезаряжаемые батареи", seen);
    }
    // OX1 Optical Explorer highlights
    if (/\bOX1\b|Optical Explorer/i.test(plain)) {
      if (/менее чем за 3 секунды|за считанные секунды/i.test(plain)) {
        pushChar(charItems, "Время теста", "менее 3 с (IL/ORL/длина)", seen);
      }
      if (/до 40 км/i.test(plain)) {
        pushChar(charItems, "Дальность", "до 40 км (SM)", seen);
      }
      if (/Click-Out/i.test(plain)) {
        pushChar(charItems, "Разъём Click-Out", "Да (PRO)", seen);
      }
      if (/более 10 часов|до 10 часов/i.test(plain)) {
        pushChar(charItems, "Автономная работа", "более 10 часов", seen);
      }
      if (/измеритель мощности и источник/i.test(plain)) {
        pushChar(charItems, "OPM + источник", "Встроенные", seen);
      }
    }
  }

  const chars =
    charItems.length > 0
      ? [{ name: "Характеристики", items: charItems.slice(0, 28) }]
      : [];

  return { description, chars };
}

/** Short RU fallback when scraped HTML collapses to nothing useful. */
export function fallbackExfoDescription(
  name: string,
  articul: string,
  sectionName = "",
): string {
  const title = improveExfoDisplayName(name, articul, sectionName);
  const model = cleanExfoModel(articul, name);
  if (/^FPM-\d/i.test(model)) {
    return `<p><strong>${title}</strong> — портативный измеритель оптической мощности EXFO для полевого и лабораторного тестирования волоконно-оптических линий. Подходит для контроля уровня сигнала на одномодовых и многомодовых волокнах.</p>`;
  }
  if (/^FLS-\d/i.test(model)) {
    return `<p><strong>${title}</strong> — источник оптического излучения EXFO для тестирования и диагностики волоконно-оптических линий.</p>`;
  }
  if (/^FOT-5200/i.test(model)) {
    return `<p><strong>${title}</strong> — портативный анализатор CWDM-каналов EXFO для контроля спектра и уровней в системах с грубым спектральным уплотнением.</p>`;
  }
  if (/^FOT-5205/i.test(model)) {
    return `<p><strong>${title}</strong> — портативный анализатор DWDM-каналов EXFO для контроля спектра и уровней в системах с плотным спектральным уплотнением.</p>`;
  }
  if (/^FOT-\d/i.test(model)) {
    return `<p><strong>${title}</strong> — оптический тестер EXFO (OLTS) для измерения потерь в волоконно-оптических линиях связи.</p>`;
  }
  if (/^LFD-\d/i.test(model)) {
    return `<p><strong>${title}</strong> — детектор активного волокна EXFO для безопасного определения наличия сигнала в оптическом волокне без разрыва линии.</p>`;
  }
  const section = String(sectionName || "").trim();
  const where = section ? ` из раздела «${section}»` : "";
  return `<p><strong>${title}</strong> — оборудование EXFO (${model})${where}. Подробные характеристики и комплектация уточняются при заказе.</p>`;
}
