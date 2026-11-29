import Link from "next/link";
import type { ProductModificationRow } from "@/lib/product-description";
import { formatPrice, hasPrice } from "@/lib/format";

interface ProductModificationsProps {
  rows: ProductModificationRow[];
}

/** Structured «Доступные модификации» table (same visual language as characteristics). */
export function ProductModifications({ rows }: ProductModificationsProps) {
  if (!rows.length) return null;

  const showPrice = rows.some(
    (row) => hasPrice(row.price) || Boolean(row.priceLabel),
  );

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="mb-3 text-lg font-bold text-black">Доступные модификации</h2>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-100/90 text-left text-xs font-semibold uppercase tracking-wide text-black/70">
              <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2.5">Модель</th>
              <th className="w-full border-b border-slate-200 px-3 py-2.5">
                Комплектация / порты
              </th>
              {showPrice ? (
                <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2.5 text-right">
                  Цена
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const modelNode = (
                <span className="font-mono text-[13px] tracking-tight">{row.model}</span>
              );
              const priceText = row.priceLabel
                ? row.priceLabel
                : hasPrice(row.price)
                  ? formatPrice(row.price, "BYN")
                  : showPrice
                    ? "По запросу"
                    : "";

              return (
                <tr key={`${row.sku || row.model}-${row.description}`} className="odd:bg-slate-50/80">
                  <td className="whitespace-nowrap align-top border-b border-slate-200 px-3 py-3 font-semibold text-black">
                    {row.sku ? (
                      <Link
                        href={`/product/${encodeURIComponent(row.sku)}`}
                        className="hover:underline"
                      >
                        {modelNode}
                      </Link>
                    ) : (
                      modelNode
                    )}
                  </td>
                  <td className="w-full align-top break-words border-b border-slate-200 px-3 py-3 text-black/80">
                    {row.lines.length > 1 ? (
                      <ul className="space-y-1.5">
                        {row.lines.map((line) => (
                          <li key={line} className="leading-snug">
                            {line}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="leading-snug">{row.description}</span>
                    )}
                  </td>
                  {showPrice ? (
                    <td className="whitespace-nowrap align-top border-b border-slate-200 px-3 py-3 text-right font-medium text-black">
                      {priceText}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
