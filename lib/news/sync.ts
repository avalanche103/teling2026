import type { NewsSource } from "@/lib/types";
import { enrichNewsBodies } from "./enrich";
import { fetchHtmlDrafts } from "./fetch-html";
import { fetchRssDrafts } from "./fetch-rss";
import {
  insertDraftsFromSource,
  patchNewsSource,
  readNewsSources,
  type IncomingNewsDraft,
} from "./store";

export type SyncSourceResult = {
  sourceId: string;
  brand: string;
  ok: boolean;
  added: number;
  skipped: number;
  fetched: number;
  error?: string;
};

export type SyncAllResult = {
  ok: boolean;
  syncedAt: string;
  sources: SyncSourceResult[];
  added: number;
  skipped: number;
  bodies?: {
    attempted: number;
    filled: number;
    failed: number;
  };
};

async function fetchDraftsForSource(source: NewsSource): Promise<IncomingNewsDraft[]> {
  if (source.type === "rss") {
    const feedUrl = source.feedUrl?.trim();
    if (!feedUrl) throw new Error("RSS source has no feedUrl");
    return fetchRssDrafts(feedUrl);
  }
  if (source.type === "html") {
    return fetchHtmlDrafts(source);
  }
  throw new Error(`Unknown source type: ${(source as NewsSource).type}`);
}

export async function syncNewsSource(source: NewsSource): Promise<SyncSourceResult> {
  try {
    const drafts = await fetchDraftsForSource(source);
    const { added, skipped } = await insertDraftsFromSource(source, drafts);
    await patchNewsSource(source.id, {
      lastFetchedAt: new Date().toISOString(),
      lastError: null,
    });
    return {
      sourceId: source.id,
      brand: source.brand,
      ok: true,
      added,
      skipped,
      fetched: drafts.length,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await patchNewsSource(source.id, {
      lastFetchedAt: new Date().toISOString(),
      lastError: message.slice(0, 500),
    });
    return {
      sourceId: source.id,
      brand: source.brand,
      ok: false,
      added: 0,
      skipped: 0,
      fetched: 0,
      error: message,
    };
  }
}

export async function syncAllSources(options?: {
  onlyEnabled?: boolean;
  sourceIds?: string[];
  enrichLimit?: number;
  skipEnrich?: boolean;
}): Promise<SyncAllResult> {
  const onlyEnabled = options?.onlyEnabled !== false;
  let sources = await readNewsSources();
  if (onlyEnabled) {
    sources = sources.filter((s) => s.enabled);
  }
  if (options?.sourceIds?.length) {
    const allow = new Set(options.sourceIds);
    sources = sources.filter((s) => allow.has(s.id));
  }

  const results: SyncSourceResult[] = [];
  for (const source of sources) {
    results.push(await syncNewsSource(source));
  }

  const added = results.reduce((sum, r) => sum + r.added, 0);
  const skipped = results.reduce((sum, r) => sum + r.skipped, 0);
  const ok = results.every((r) => r.ok);

  let bodies: SyncAllResult["bodies"];
  if (!options?.skipEnrich) {
    const enrich = await enrichNewsBodies({
      limit: options?.enrichLimit ?? Math.max(40, added + 10),
    });
    bodies = {
      attempted: enrich.attempted,
      filled: enrich.filled,
      failed: enrich.failed,
    };
  }

  return {
    ok,
    syncedAt: new Date().toISOString(),
    sources: results,
    added,
    skipped,
    bodies,
  };
}
