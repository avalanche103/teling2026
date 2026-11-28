"use client";

import { useMemo, useState } from "react";
import type { ProductCharGroup } from "@/lib/types";

interface ProductCharacteristicsProps {
  groups: ProductCharGroup[];
  heightPx?: number;
  /** Stretch to match the sibling column (description + modifications). */
  stretch?: boolean;
}

function pickDefaultGroupIndex(groups: ProductCharGroup[]): number {
  const mainIndex = groups.findIndex((group) =>
    group.name.toLowerCase().includes("основ"),
  );
  return mainIndex >= 0 ? mainIndex : 0;
}

export function ProductCharacteristics({
  groups,
  heightPx,
  stretch = false,
}: ProductCharacteristicsProps) {
  const safeGroups = useMemo(
    () => groups.filter((group) => group.items.length > 0),
    [groups],
  );
  const [activeIndex, setActiveIndex] = useState(() => pickDefaultGroupIndex(safeGroups));

  if (safeGroups.length === 0) {
    return null;
  }

  const activeGroup = safeGroups[activeIndex] ?? safeGroups[0]!;
  const multiGroup = safeGroups.length > 1;
  const showGroupHeading =
    multiGroup && !/^характеристики$/i.test(String(activeGroup.name || "").trim());
  const heightClass = stretch
    ? "h-full min-h-0"
    : heightPx
      ? "lg:h-[var(--details-height)]"
      : "";

  return (
    <div
      className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 ${heightClass}`}
      style={
        heightPx && !stretch
          ? ({ "--details-height": `${heightPx}px` } as { [key: string]: string })
          : undefined
      }
    >
      <h2 className="mb-3 shrink-0 text-lg font-bold text-black">Характеристики</h2>

      {multiGroup ? (
        <div className="mb-3 flex shrink-0 flex-wrap gap-3 text-sm">
          {safeGroups.map((group, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={`${group.name}-${idx}`}
                onClick={() => setActiveIndex(idx)}
                className={active
                  ? "font-semibold text-black underline"
                  : "text-black/70 underline decoration-dotted hover:text-black"
                }
              >
                {group.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {showGroupHeading ? (
        <h3 className="mb-2 shrink-0 text-sm font-bold uppercase tracking-wide text-black/70">
          {activeGroup.name}
        </h3>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <tbody>
            {activeGroup.items.map((item, itemIdx) => (
              <tr key={`${item.name}-${itemIdx}`} className="odd:bg-slate-100/80">
                <td className="w-1/2 border-b border-slate-200 px-3 py-2 align-top text-black/80">
                  {item.name}
                </td>
                <td className="border-b border-slate-200 px-3 py-2 align-top font-medium text-black">
                  {item.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
