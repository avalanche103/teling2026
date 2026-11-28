import Link from "next/link";

export interface ProductCompatibleLinkRow {
  sku: string;
  model: string;
  kind: string;
}

interface ProductCompatibleLinksProps {
  title: string;
  rows: ProductCompatibleLinkRow[];
}

/** Compact linked table of compatible platforms / modules (below modifications). */
export function ProductCompatibleLinks({ title, rows }: ProductCompatibleLinksProps) {
  if (!rows.length) return null;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="mb-3 text-lg font-bold text-black">{title}</h2>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-100/90 text-left text-xs font-semibold uppercase tracking-wide text-black/70">
              <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2.5">Модель</th>
              <th className="w-full border-b border-slate-200 px-3 py-2.5">Тип</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.sku} className="odd:bg-slate-50/80">
                <td className="whitespace-nowrap align-top border-b border-slate-200 px-3 py-3 font-semibold text-black">
                  <Link
                    href={`/product/${encodeURIComponent(row.sku)}`}
                    className="font-mono text-[13px] tracking-tight text-sky-800 underline-offset-2 hover:underline"
                  >
                    {row.model}
                  </Link>
                </td>
                <td className="w-full align-top break-words border-b border-slate-200 px-3 py-3 text-black/80">
                  <span className="leading-snug">{row.kind}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
