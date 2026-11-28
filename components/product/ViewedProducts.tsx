"use client";

import { useEffect, useMemo, useState } from "react";
import type { ProductSummary } from "@/lib/types";
import { ProductCard } from "@/components/catalog/ProductCard";

const STORAGE_KEY = "viewed-products-skus";
const HISTORY_LIMIT = 20;
const RENDER_LIMIT = 8;

interface ViewedProductsProps {
  currentSku: string;
}

interface ViewedProductsResponse {
  items: ProductSummary[];
}

function readViewedSkus(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  } catch {
    return [];
  }
}

function writeViewedSkus(skus: string[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(skus));
}

function mergeCurrentSku(currentSku: string, existing: string[]): string[] {
  const normalized = [currentSku, ...existing]
    .map((sku) => sku.trim())
    .filter((sku) => sku.length > 0);
  return Array.from(new Set(normalized)).slice(0, HISTORY_LIMIT);
}

export function ViewedProducts({ currentSku }: ViewedProductsProps) {
  const [items, setItems] = useState<ProductSummary[]>([]);

  useEffect(() => {
    const merged = mergeCurrentSku(currentSku, readViewedSkus());
    writeViewedSkus(merged);

    const requestSkus = merged.filter((sku) => sku !== currentSku).slice(0, RENDER_LIMIT);
    if (requestSkus.length === 0) {
      setItems([]);
      return;
    }

    const params = new URLSearchParams();
    for (const sku of requestSkus) params.append("sku", sku);

    fetch(`/api/products/by-skus?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ViewedProductsResponse;
        const bySku = new Map(data.items.map((item) => [item.sku, item]));
        // Keep history order from localStorage in final cards.
        const ordered = requestSkus
          .map((sku) => bySku.get(sku) ?? null)
          .filter((item): item is ProductSummary => Boolean(item));
        setItems(ordered);
      })
      .catch(() => {
        setItems([]);
      });
  }, [currentSku]);

  const visibleItems = useMemo(() => items.slice(0, RENDER_LIMIT), [items]);

  if (visibleItems.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-black text-black">Вы смотрели</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleItems.map((product) => (
          <ProductCard key={`viewed-${product.sku}`} product={product} />
        ))}
      </div>
    </section>
  );
}
