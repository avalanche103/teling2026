import type { ProductModificationRow } from "@/lib/product-description";

interface ProductModificationsProps {
  rows: ProductModificationRow[];
}

/** Structured «Доступные модификации» table (same visual language as characteristics). */
export function ProductModifications({ rows }: ProductModificationsProps) {
  if (!rows.length) return null;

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
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.model} className="odd:bg-slate-50/80">
                <td className="whitespace-nowrap align-top border-b border-slate-200 px-3 py-3 font-semibold text-black">
                  <span className="font-mono text-[13px] tracking-tight">{row.model}</span>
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
