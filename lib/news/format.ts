/** Client-safe date formatting for news cards (no Node/fs). */
export function formatNewsDate(iso: string, locale = "ru-RU"): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(ms));
}
