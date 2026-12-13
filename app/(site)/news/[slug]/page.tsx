import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/catalog/ProductCard";
import { loadRelatedProductCards } from "@/lib/news/related-products";
import { formatNewsDate, getPublishedNewsBySlug } from "@/lib/news/public";

/** Status can change after publish; avoid stale prerender for missing/hidden items. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const item = await getPublishedNewsBySlug(slug);
  if (!item) {
    return { title: "Новость не найдена | Телинг групп" };
  }
  return {
    title: `${item.title} | Телинг групп`,
    description: item.summary || undefined,
    openGraph: {
      title: item.title,
      description: item.summary || undefined,
      images: item.imageUrl ? [item.imageUrl] : undefined,
    },
  };
}

export default async function NewsArticlePage(props: PageProps) {
  const { slug } = await props.params;
  const item = await getPublishedNewsBySlug(slug);
  if (!item) notFound();

  const relatedProducts = loadRelatedProductCards(item.relatedSkus);

  return (
    <main className="flex-1 bg-slate-50/60">
      <article className="mx-auto w-full max-w-3xl px-4 py-10 lg:px-6 lg:py-14">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {item.brand}
          {item.publishedAt ? ` · ${formatNewsDate(item.publishedAt)}` : null}
        </p>
        <h1 className="mt-3 text-balance text-3xl font-black tracking-tight text-black sm:text-4xl">
          {item.title}
        </h1>

        {/* Summary only when full body is missing — otherwise it duplicates the article lead. */}
        {!item.bodyHtml && item.summary ? (
          <p className="mt-4 text-lg text-black/75">{item.summary}</p>
        ) : null}

        {item.imageUrl ? (
          <div
            className="relative mt-6 mb-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:mt-8"
            style={{ aspectRatio: "16 / 9" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.imageUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </div>
        ) : null}

        {item.bodyHtml ? (
          <div
            className="product-description news-article-body prose prose-slate mt-8 max-w-none rounded-2xl border border-slate-200 bg-white p-6 text-[15px] leading-7 text-black shadow-sm sm:p-8 prose-headings:font-bold prose-headings:tracking-tight prose-headings:text-black prose-p:text-black/90 prose-a:font-semibold prose-a:text-slate-900 prose-a:underline prose-a:underline-offset-4 prose-li:text-black/90 prose-strong:text-black prose-blockquote:border-slate-300 prose-blockquote:text-black/80 [&_h2]:mt-8 [&_h2]:text-2xl [&_ul]:list-disc [&_ol]:list-decimal"
            dangerouslySetInnerHTML={{ __html: item.bodyHtml }}
          />
        ) : (
          <p className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-slate-600 shadow-sm">
            Текст статьи ещё не загружен. Запустите синхронизацию в админке.
          </p>
        )}

        {relatedProducts.length > 0 ? (
          <section className="mt-12">
            <h2 className="mb-4 text-xl font-black text-black">Товары из новости</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {relatedProducts.map((product) => (
                <ProductCard key={`news-related-${product.sku}`} product={product} />
              ))}
            </div>
          </section>
        ) : null}

        <p className="mt-12 border-t border-slate-200 pt-6">
          <Link
            href="/news"
            className="text-sm font-semibold text-slate-700 underline-offset-4 hover:underline"
          >
            ← Новости
          </Link>
        </p>
      </article>
    </main>
  );
}
