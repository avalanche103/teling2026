/** Normalize a news URL for dedup (strip hash, trailing slash, lowercase host). */
export function normalizeNewsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    let pathname = url.pathname;
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    url.pathname = pathname;
    return url.toString();
  } catch {
    return trimmed.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
  }
}

export function absoluteUrl(href: string, baseUrl?: string): string {
  const value = href.trim();
  if (!value) return "";
  try {
    return new URL(value, baseUrl || undefined).toString();
  } catch {
    return value;
  }
}

/** Strip HTML tags and collapse whitespace for summaries. */
export function stripHtml(html: string, maxLen = 400): string {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

const RU_MONTH_INDEX: Record<string, number> = {
  января: 1,
  февраля: 2,
  марта: 3,
  апреля: 4,
  мая: 5,
  июня: 6,
  июля: 7,
  августа: 8,
  сентября: 9,
  октября: 10,
  ноября: 11,
  декабря: 12,
};

export function parseLooseDate(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;

  // Prefer DD.MM.YYYY before Date.parse — V8 treats "08.12.2026" as US MM.DD.YYYY.
  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
  }

  // "2 апреля 2026" / "02 апреля 2026 г."
  const ru = /^(\d{1,2})\s+([а-яё]+)\s+(\d{4})(?:\s*г(?:ода|\.)?)?\.?$/i.exec(value);
  if (ru) {
    const day = Number(ru[1]);
    const month = RU_MONTH_INDEX[ru[2].toLowerCase()];
    const year = Number(ru[3]);
    if (month && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
  }

  const iso = Date.parse(value);
  if (!Number.isNaN(iso)) return new Date(iso).toISOString();

  return null;
}

export function newNewsId(prefix = "news"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
