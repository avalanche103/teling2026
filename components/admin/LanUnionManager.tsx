"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SectionMap, SectionMapAction } from "@/lib/lan-union/store";
import { SCS_PARENT_ID } from "@/lib/lan-union/section-hints";

interface CatalogSectionOption {
  id: number;
  name: string;
  parent: number | null;
  external_id: string;
  selected_filters?: string[];
}

interface AnalysisSection {
  title: string;
  productCount: number;
  mapping: SectionMapAction;
}

interface AnalysisPayload {
  settings: {
    rubToBynRate: number;
    markupPercent: number;
    statusDeliveryMap: Record<string, string>;
    skipStatuses: string[];
  };
  sectionMap: SectionMap;
  sections: AnalysisSection[];
  counts: {
    copperProducts: number;
    selectedProducts: number;
    skippedOptical: number;
    skippedDiscontinued: number;
    willCreateSections: number;
    willSkipSections: number;
  };
}

interface PendingProduct {
  id: number;
  sku: string;
  vendor: string;
  articul: string;
  name: string;
  section_id: number;
  section_name: string;
  price: number;
  timeDelivery: string;
  hasUrl: boolean;
  hasDescription: boolean;
  hasPictures: boolean;
  pictureCount: number;
}

const STATUS_KEYS = ["Складская позиция", "Быстрая поставка", "Под заказ"] as const;

function mappingToSelectValue(mapping: SectionMapAction): string {
  if (mapping.action === "skip") return "skip";
  if (mapping.action === "existing") return `existing:${mapping.sectionId}`;
  return `create:${mapping.externalId}`;
}

function selectValueToMapping(
  value: string,
  section: AnalysisSection,
  catalog: CatalogSectionOption[],
): SectionMapAction {
  if (value === "skip") return { action: "skip" };
  if (value.startsWith("existing:")) {
    return { action: "existing", sectionId: Number(value.slice("existing:".length)) };
  }
  if (value.startsWith("create:")) {
    const externalId = value.slice("create:".length);
    const known = catalog.find((s) => s.external_id === externalId);
    if (known) {
      return {
        action: "create",
        name: known.name,
        externalId,
        parentId: known.parent ?? SCS_PARENT_ID,
        selectedFilters: known.selected_filters?.length
          ? known.selected_filters
          : ["brand", "price"],
      };
    }
    return {
      action: "create",
      name: section.title,
      externalId,
      parentId: SCS_PARENT_ID,
      selectedFilters: ["brand", "price"],
    };
  }
  return { action: "skip" };
}

export function LanUnionManager() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisPayload | null>(null);
  const [catalogSections, setCatalogSections] = useState<CatalogSectionOption[]>([]);
  const [sectionMap, setSectionMap] = useState<SectionMap>({});
  const [rubToBynRate, setRubToBynRate] = useState(0.035);
  const [markupPercent, setMarkupPercent] = useState(15);
  const [statusDeliveryMap, setStatusDeliveryMap] = useState<Record<string, string>>({
    "Складская позиция": "1-2 дня",
    "Быстрая поставка": "1-3 дня",
    "Под заказ": "По запросу",
  });
  const [priceMeta, setPriceMeta] = useState<{
    fetchedAt?: string;
    sourceName?: string;
    sheetName?: string;
    productCount?: number;
    skippedOptical?: number;
    skippedDiscontinued?: number;
    totalSheetProducts?: number;
  } | null>(null);
  const [storeCount, setStoreCount] = useState(0);
  const [pending, setPending] = useState<PendingProduct[]>([]);
  const [selectedPending, setSelectedPending] = useState<number[]>([]);
  const [pendingSections, setPendingSections] = useState<Record<number, number>>({});

  const loadPending = useCallback(async () => {
    const res = await fetch("/api/admin/lan-union/pending", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setPending(json.products || []);
    setSelectedPending((prev) =>
      prev.filter((id) => (json.products || []).some((p: PendingProduct) => p.id === id)),
    );
  }, []);

  const loadAnalyze = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/admin/lan-union/analyze", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Ошибка анализа");
      setLoading(false);
      return;
    }
    setPriceMeta(json.price);
    setStoreCount(json.storeCount || 0);
    setAnalysis(json.analysis);
    setSectionMap(json.analysis.sectionMap);
    setRubToBynRate(json.analysis.settings.rubToBynRate ?? 0.035);
    setMarkupPercent(json.analysis.settings.markupPercent ?? 15);
    setStatusDeliveryMap(
      json.analysis.settings.statusDeliveryMap || {
        "Складская позиция": "1-2 дня",
        "Быстрая поставка": "1-3 дня",
        "Под заказ": "По запросу",
      },
    );
    setCatalogSections(json.catalogSections || []);
    setLoading(false);
    await loadPending();
  }, [loadPending]);

  useEffect(() => {
    void loadAnalyze();
  }, [loadAnalyze]);

  const existingOptions = useMemo(() => {
    const prefer = catalogSections.filter(
      (s) =>
        s.id === SCS_PARENT_ID ||
        s.parent === SCS_PARENT_ID ||
        [512, 513, 514, 515, 686, 687, 688, 689].includes(s.id),
    );
    const rest = catalogSections.filter((s) => !prefer.some((p) => p.id === s.id));
    return [...prefer, ...rest].map((s) => ({
      value: `existing:${s.id}`,
      label: `${s.id} · ${s.name}`,
    }));
  }, [catalogSections]);

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Выберите файл прайса Lan Union (.xls)");
      return;
    }
    setBusy("upload");
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("rubToBynRate", String(rubToBynRate));
      form.append("markupPercent", String(markupPercent));
      const res = await fetch("/api/admin/lan-union/upload", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка загрузки прайса");
      setMessage(
        `Прайс загружен: ${json.productCount} медных позиций` +
          (json.skippedOptical ? `, пропущено ВО ${json.skippedOptical}` : "") +
          (json.skippedDiscontinued ? `, снято с пр-ва ${json.skippedDiscontinued}` : "") +
          ` (${json.sourceName}).`,
      );
      await loadAnalyze();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки");
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveSettings() {
    setBusy("settings");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/lan-union/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rubToBynRate,
          markupPercent,
          statusDeliveryMap,
          skipStatuses: ["Снято с производства"],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка сохранения");
      setMessage("Настройки сохранены.");
      await loadAnalyze();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка настроек");
    } finally {
      setBusy(null);
    }
  }

  async function handleApply() {
    setBusy("apply");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/lan-union/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sectionMap,
          settings: {
            rubToBynRate,
            markupPercent,
            statusDeliveryMap,
            skipStatuses: ["Снято с производства"],
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка применения");
      setMessage(
        `Применено ${json.applied}: новых ${json.created}, обновлено ${json.updated}, скрыто ${json.hiddenAbsent}, очередь ${json.pendingNew}` +
          (json.createdSections?.length ? `; разделы: ${json.createdSections.join(", ")}` : ""),
      );
      await loadAnalyze();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка применения");
    } finally {
      setBusy(null);
    }
  }

  async function handleRebuildUrlMap() {
    setBusy("urlmap");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/lan-union/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urlMapOnly: true, limit: 800 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка sitemap");
      setMessage(`URL-map: просканировано ${json.scanned}, всего в карте ${json.mapped}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка sitemap");
    } finally {
      setBusy(null);
    }
  }

  async function handleEnrich(productIds?: number[]) {
    setBusy(productIds?.length ? "enrich-pending" : "enrich");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/lan-union/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          onlyMissing: true,
          limit: productIds?.length ? Math.min(productIds.length, 100) : 20,
          rebuildUrlMap: false,
          ...(productIds?.length ? { productIds } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка обогащения");
      setMessage(
        `Обогащение: обработано ${json.processed}, успешно ${json.succeeded}, пропущено ${json.skipped}, ошибок ${json.failed}, фото ${json.imagesDownloaded}` +
          (json.urlMapBuilt ? " (url-map обновлён)" : "") +
          (json.errors?.length ? `. ${json.errors.slice(0, 2).join("; ")}` : ""),
      );
      await loadPending();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка обогащения");
    } finally {
      setBusy(null);
    }
  }

  async function handlePublishSelected() {
    if (selectedPending.length === 0) return;
    setBusy("publish");
    setError(null);
    setMessage(null);
    try {
      const groups = new Map<string, number[]>();
      for (const id of selectedPending) {
        const sectionId = pendingSections[id];
        const key = typeof sectionId === "number" ? String(sectionId) : "";
        const list = groups.get(key) || [];
        list.push(id);
        groups.set(key, list);
      }
      let published = 0;
      for (const [key, ids] of groups) {
        const res = await fetch("/api/admin/lan-union/publish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids,
            ...(key ? { sectionId: Number(key) } : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Ошибка публикации");
        published += json.published || 0;
      }
      setMessage(`Опубликовано товаров: ${published}`);
      setSelectedPending([]);
      await loadPending();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка публикации");
    } finally {
      setBusy(null);
    }
  }

  function updateSectionMapping(title: string, value: string, section: AnalysisSection) {
    setSectionMap((prev) => ({
      ...prev,
      [title]: selectValueToMapping(value, section, catalogSections),
    }));
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Загрузка…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lan Union — медная СКС</h2>
            <p className="mt-1 text-sm text-slate-500">
              Прайс:{" "}
              {priceMeta?.productCount
                ? `${priceMeta.productCount} медных` +
                  (priceMeta.sheetName ? ` «${priceMeta.sheetName}»` : "") +
                  (priceMeta.sourceName ? ` (${priceMeta.sourceName})` : "")
                : "не загружен"}
              {" · "}В каталоге: {storeCount}
              {" · "}Очередь: {pending.length}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xls,.xlsx,application/vnd.ms-excel"
              className="hidden"
              onChange={() => void handleUpload()}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={Boolean(busy)}
              className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy === "upload" ? "Загрузка…" : "Загрузить прайс"}
            </button>
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={Boolean(busy) || !priceMeta?.productCount}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busy === "apply" ? "Применение…" : "Применить в каталог"}
            </button>
            <button
              type="button"
              onClick={() => void handleEnrich()}
              disabled={Boolean(busy) || storeCount === 0}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy === "enrich" ? "Enrich…" : "Enrich с lan-union.ru"}
            </button>
            <button
              type="button"
              onClick={() => void handleRebuildUrlMap()}
              disabled={Boolean(busy)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy === "urlmap" ? "Sitemap…" : "Собрать URL-map"}
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        )}
        {message && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Курс и наценка
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-slate-600">RUB → BYN</span>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={rubToBynRate}
                onChange={(e) => setRubToBynRate(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-600">Наценка, %</span>
              <input
                type="number"
                step="1"
                min="0"
                value={markupPercent}
                onChange={(e) => setMarkupPercent(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveSettings()}
            disabled={Boolean(busy)}
            className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === "settings" ? "Сохранение…" : "Сохранить настройки"}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Статус → срок поставки
          </h3>
          <div className="mt-3 space-y-2">
            {STATUS_KEYS.map((status) => (
              <label key={status} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 text-slate-700">{status}</span>
                <input
                  type="text"
                  value={statusDeliveryMap[status] || ""}
                  onChange={(e) =>
                    setStatusDeliveryMap((prev) => ({ ...prev, [status]: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Срок на сайте"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            «Снято с производства» не импортируется. Срок показывается на карточке товара.
          </p>
        </div>
      </div>

      {analysis && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Секции прайса → каталог
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Медь: {analysis.counts.copperProducts}, к применению:{" "}
                {analysis.counts.selectedProducts}, ВО пропущено:{" "}
                {analysis.counts.skippedOptical}, skip-секций:{" "}
                {analysis.counts.willSkipSections}
              </p>
            </div>
          </div>
          <div className="mt-4 max-h-96 overflow-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Секция прайса</th>
                  <th className="py-2 pr-3">Поз.</th>
                  <th className="py-2">Раздел сайта</th>
                </tr>
              </thead>
              <tbody>
                {analysis.sections.map((section) => (
                  <tr key={section.title} className="border-t border-slate-100">
                    <td className="py-2 pr-3 text-slate-800">{section.title}</td>
                    <td className="py-2 pr-3 text-slate-500">{section.productCount}</td>
                    <td className="py-2">
                      <select
                        value={mappingToSelectValue(
                          sectionMap[section.title] || section.mapping || { action: "skip" },
                        )}
                        onChange={(e) =>
                          updateSectionMapping(section.title, e.target.value, section)
                        }
                        className="w-full max-w-md rounded-lg border border-slate-300 px-2 py-1.5"
                      >
                        <option value="skip">— пропустить —</option>
                        {existingOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              Очередь публикации
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Новые товары скрыты, пока не опубликованы. Выбрано: {selectedPending.length}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedPending(pending.map((p) => p.id))
              }
              disabled={!pending.length || Boolean(busy)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Выбрать все
            </button>
            <button
              type="button"
              onClick={() => void handleEnrich(selectedPending)}
              disabled={!selectedPending.length || Boolean(busy)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {busy === "enrich-pending" ? "Enrich…" : "Enrich выбранных"}
            </button>
            <button
              type="button"
              onClick={() => void handlePublishSelected()}
              disabled={!selectedPending.length || Boolean(busy)}
              className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy === "publish" ? "Публикация…" : "Опубликовать"}
            </button>
          </div>
        </div>

        <div className="mt-4 max-h-[28rem] overflow-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-2" />
                <th className="py-2 pr-2">Артикул</th>
                <th className="py-2 pr-2">Название</th>
                <th className="py-2 pr-2">Цена</th>
                <th className="py-2 pr-2">Срок</th>
                <th className="py-2 pr-2">Контент</th>
                <th className="py-2">Раздел</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 align-top">
                  <td className="py-2 pr-2">
                    <input
                      type="checkbox"
                      checked={selectedPending.includes(p.id)}
                      onChange={(e) => {
                        setSelectedPending((prev) =>
                          e.target.checked
                            ? [...prev, p.id]
                            : prev.filter((id) => id !== p.id),
                        );
                      }}
                    />
                  </td>
                  <td className="py-2 pr-2 font-mono text-xs text-slate-600">{p.articul}</td>
                  <td className="py-2 pr-2 text-slate-900">{p.name}</td>
                  <td className="py-2 pr-2 tabular-nums">
                    {p.price > 0 ? `${p.price} Br` : "по запросу"}
                  </td>
                  <td className="py-2 pr-2 text-slate-600">{p.timeDelivery || "—"}</td>
                  <td className="py-2 pr-2 text-xs text-slate-500">
                    {p.hasDescription ? "опис." : "нет опис."}
                    {" · "}
                    {p.hasPictures ? `фото ${p.pictureCount}` : "нет фото"}
                  </td>
                  <td className="py-2">
                    <select
                      value={pendingSections[p.id] ?? p.section_id}
                      onChange={(e) =>
                        setPendingSections((prev) => ({
                          ...prev,
                          [p.id]: Number(e.target.value),
                        }))
                      }
                      className="max-w-[14rem] rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      {existingOptions.map((opt) => (
                        <option key={opt.value} value={Number(opt.value.replace("existing:", ""))}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {!pending.length && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-sm text-slate-500">
                    Очередь пуста — загрузите и примените прайс.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
