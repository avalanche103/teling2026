"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { NewsHtmlSelectors, NewsItem, NewsItemStatus, NewsSource } from "@/lib/types";
import { newsPath } from "@/lib/news/slug";

type Tab = "draft" | "published" | "hidden" | "sources";

const TABS: { id: Tab; label: string }[] = [
  { id: "draft", label: "Черновики" },
  { id: "published", label: "Опубликованные" },
  { id: "hidden", label: "Скрытые" },
  { id: "sources", label: "Источники" },
];

function formatDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(ms));
}

const emptyManual = {
  brand: "",
  title: "",
  summary: "",
  url: "",
  publishedAt: "",
};

const emptySourceForm = {
  brand: "",
  type: "rss" as "rss" | "html",
  feedUrl: "",
  listUrl: "",
  baseUrl: "",
  item: "",
  title: "",
  link: "",
  date: "",
  summary: "",
  image: "",
  enabled: true,
};

export function NewsManager() {
  const [tab, setTab] = useState<Tab>("draft");
  const [items, setItems] = useState<NewsItem[]>([]);
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [manual, setManual] = useState(emptyManual);
  const [sourceForm, setSourceForm] = useState(emptySourceForm);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const loadItems = useCallback(async (status: NewsItemStatus) => {
    const res = await fetch(`/api/admin/news?status=${status}`);
    if (!res.ok) throw new Error("Не удалось загрузить новости");
    const data = await res.json();
    setItems(Array.isArray(data.items) ? data.items : []);
  }, []);

  const loadSources = useCallback(async () => {
    const res = await fetch("/api/admin/news/sources");
    if (!res.ok) throw new Error("Не удалось загрузить источники");
    const data = await res.json();
    setSources(Array.isArray(data.sources) ? data.sources : []);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "sources") {
        await loadSources();
      } else {
        await loadItems(tab);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, [tab, loadItems, loadSources]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    setSelectedIds([]);
  }, [tab]);

  const draftCountLabel = useMemo(() => {
    if (tab !== "draft") return null;
    return items.length;
  }, [tab, items.length]);

  async function handleSync() {
    setSyncing(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/news/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      const bodies = data.bodies
        ? `; тексты: ${data.bodies.filled}/${data.bodies.attempted}`
        : "";
      setMessage(
        `Синхронизация: +${data.added} новых, пропущено ${data.skipped}. Источников OK: ${
          (data.sources || []).filter((s: { ok: boolean }) => s.ok).length
        }/${(data.sources || []).length}${bodies}`
      );
      if (tab !== "sources") {
        await loadItems(tab === "draft" ? "draft" : tab);
      } else {
        await loadSources();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка sync");
    } finally {
      setSyncing(false);
    }
  }

  async function setStatus(id: string, status: NewsItemStatus) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/news/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Не удалось обновить");
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setMessage(
        status === "published"
          ? "Опубликовано"
          : status === "hidden"
            ? "Скрыто"
            : "Вернуто в черновики"
      );
      if (tab !== "sources") {
        await loadItems(tab);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка обновления");
    } finally {
      setSaving(false);
    }
  }

  async function publishSelected() {
    if (selectedIds.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      let published = 0;
      for (const id of selectedIds) {
        const res = await fetch(`/api/admin/news/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "published" }),
        });
        if (res.ok) published += 1;
      }
      setSelectedIds([]);
      setMessage(`Опубликовано: ${published}`);
      if (tab !== "sources") {
        await loadItems(tab);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка публикации");
    } finally {
      setSaving(false);
    }
  }

  async function createManual(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: manual.brand,
          title: manual.title,
          summary: manual.summary,
          url: manual.url,
          publishedAt: manual.publishedAt || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось создать");
      setManual(emptyManual);
      setMessage("Черновик добавлен");
      setTab("draft");
      await loadItems("draft");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка создания");
    } finally {
      setSaving(false);
    }
  }

  async function createSource(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const selectors: NewsHtmlSelectors | undefined =
        sourceForm.type === "html"
          ? {
              item: sourceForm.item,
              title: sourceForm.title,
              link: sourceForm.link,
              date: sourceForm.date || undefined,
              summary: sourceForm.summary || undefined,
              image: sourceForm.image || undefined,
            }
          : undefined;

      const res = await fetch("/api/admin/news/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: sourceForm.brand,
          type: sourceForm.type,
          enabled: sourceForm.enabled,
          feedUrl: sourceForm.type === "rss" ? sourceForm.feedUrl : undefined,
          listUrl: sourceForm.type === "html" ? sourceForm.listUrl : undefined,
          baseUrl: sourceForm.type === "html" ? sourceForm.baseUrl || undefined : undefined,
          selectors,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось создать источник");
      setSourceForm(emptySourceForm);
      setMessage("Источник добавлен");
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка источника");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSource(source: NewsSource) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/news/sources/${source.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Не удалось обновить источник");
      }
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка источника");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                tab === t.id
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
              {t.id === "draft" && draftCountLabel != null ? (
                <span className="ml-1 text-slate-400">({draftCountLabel})</span>
              ) : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {syncing ? "Синхронизация…" : "Синхронизировать сейчас"}
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      ) : null}

      {loading ? (
        <div className="p-6 text-center text-slate-600">Загрузка...</div>
      ) : tab === "sources" ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void createSource(e)}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-base font-bold text-slate-900">Новый источник</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <input
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Бренд"
                value={sourceForm.brand}
                onChange={(e) => setSourceForm((s) => ({ ...s, brand: e.target.value }))}
                required
              />
              <select
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={sourceForm.type}
                onChange={(e) =>
                  setSourceForm((s) => ({
                    ...s,
                    type: e.target.value === "html" ? "html" : "rss",
                  }))
                }
              >
                <option value="rss">RSS / Atom</option>
                <option value="html">HTML раздел новостей</option>
              </select>
              {sourceForm.type === "rss" ? (
                <input
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                  placeholder="feedUrl"
                  value={sourceForm.feedUrl}
                  onChange={(e) => setSourceForm((s) => ({ ...s, feedUrl: e.target.value }))}
                  required
                />
              ) : (
                <>
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                    placeholder="listUrl"
                    value={sourceForm.listUrl}
                    onChange={(e) => setSourceForm((s) => ({ ...s, listUrl: e.target.value }))}
                    required
                  />
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                    placeholder="baseUrl (опционально)"
                    value={sourceForm.baseUrl}
                    onChange={(e) => setSourceForm((s) => ({ ...s, baseUrl: e.target.value }))}
                  />
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="selectors.item"
                    value={sourceForm.item}
                    onChange={(e) => setSourceForm((s) => ({ ...s, item: e.target.value }))}
                    required
                  />
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="selectors.title"
                    value={sourceForm.title}
                    onChange={(e) => setSourceForm((s) => ({ ...s, title: e.target.value }))}
                    required
                  />
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="selectors.link"
                    value={sourceForm.link}
                    onChange={(e) => setSourceForm((s) => ({ ...s, link: e.target.value }))}
                    required
                  />
                  <input
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="selectors.date (опц.)"
                    value={sourceForm.date}
                    onChange={(e) => setSourceForm((s) => ({ ...s, date: e.target.value }))}
                  />
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              Добавить источник
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <ul className="divide-y divide-slate-100">
              {sources.map((source) => (
                <li key={source.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      {source.brand}{" "}
                      <span className="text-xs font-medium uppercase text-slate-400">
                        {source.type}
                      </span>
                      {!source.enabled ? (
                        <span className="ml-2 text-xs font-semibold text-amber-600">выкл</span>
                      ) : null}
                    </p>
                    <p className="mt-1 break-all text-sm text-slate-600">
                      {source.type === "rss" ? source.feedUrl : source.listUrl}
                    </p>
                    {source.lastFetchedAt ? (
                      <p className="mt-1 text-xs text-slate-400">
                        Обход: {formatDate(source.lastFetchedAt)}
                        {source.lastError ? (
                          <span className="text-red-600"> — {source.lastError}</span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void toggleSource(source)}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {source.enabled ? "Выключить" : "Включить"}
                  </button>
                </li>
              ))}
              {sources.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-slate-500">Источников нет</li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {tab === "draft" && items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={items.length > 0 && selectedIds.length === items.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? items.map((i) => i.id) : [])
                  }
                />
                Выбрать все на вкладке
              </label>
              <button
                type="button"
                disabled={saving || selectedIds.length === 0}
                onClick={() => void publishSelected()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Опубликовать выбранные ({selectedIds.length})
              </button>
            </div>
          ) : null}

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const status = item.status || "draft";
                return (
                  <li key={item.id} className="px-4 py-4">
                    <div className="flex items-start gap-3">
                      {tab === "draft" ? (
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={selectedIds.includes(item.id)}
                          onChange={(e) => {
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, item.id]
                                : prev.filter((id) => id !== item.id)
                            );
                          }}
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {item.brand} · {formatDate(item.publishedAt)}
                          {item.sourceId === "manual" ? " · вручную" : null}
                          <span className="ml-2 normal-case text-slate-400">[{status}]</span>
                          {item.bodyHtml ? (
                            <span className="ml-2 normal-case text-emerald-700">текст есть</span>
                          ) : (
                            <span className="ml-2 normal-case text-amber-700">нет текста</span>
                          )}
                        </p>
                        <a
                          href={
                            status === "published" && item.slug
                              ? newsPath(item)
                              : item.url
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 block text-base font-bold text-slate-900 hover:underline"
                        >
                          {item.title}
                        </a>
                        {status !== "published" ? (
                          <p className="mt-1 text-xs text-slate-400">
                            Открывает оригинал у производителя (для решения о публикации)
                          </p>
                        ) : null}
                        {item.summary ? (
                          <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.summary}</p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={saving || status === "published"}
                            onClick={() => void setStatus(item.id, "published")}
                            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Опубликовать
                          </button>
                          <button
                            type="button"
                            disabled={saving || status === "draft"}
                            onClick={() => void setStatus(item.id, "draft")}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            В черновики
                          </button>
                          <button
                            type="button"
                            disabled={saving || status === "hidden"}
                            onClick={() => void setStatus(item.id, "hidden")}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Скрыть
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
              {items.length === 0 ? (
                <li className="px-4 py-10 text-center text-sm text-slate-500">Пока пусто</li>
              ) : null}
            </ul>
          </div>
        </div>
      )}

      {tab !== "sources" ? (
        <form
          onSubmit={(e) => void createManual(e)}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">Ручной пост</h2>
          <p className="mt-1 text-sm text-slate-500">Создаётся как черновик.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Бренд"
              value={manual.brand}
              onChange={(e) => setManual((m) => ({ ...m, brand: e.target.value }))}
              required
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Дата (ISO или оставьте пустым)"
              value={manual.publishedAt}
              onChange={(e) => setManual((m) => ({ ...m, publishedAt: e.target.value }))}
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
              placeholder="Заголовок"
              value={manual.title}
              onChange={(e) => setManual((m) => ({ ...m, title: e.target.value }))}
              required
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
              placeholder="URL оригинала"
              value={manual.url}
              onChange={(e) => setManual((m) => ({ ...m, url: e.target.value }))}
              required
            />
            <textarea
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
              placeholder="Краткое описание"
              rows={2}
              value={manual.summary}
              onChange={(e) => setManual((m) => ({ ...m, summary: e.target.value }))}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            Добавить черновик
          </button>
        </form>
      ) : null}
    </div>
  );
}
