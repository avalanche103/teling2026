import path from "path";

export const NEWS_DATA_DIR = path.join(process.cwd(), "data");
export const NEWS_SOURCES_FILE = path.join(NEWS_DATA_DIR, "news-sources.json");
export const NEWS_ITEMS_FILE = path.join(NEWS_DATA_DIR, "news.json");
