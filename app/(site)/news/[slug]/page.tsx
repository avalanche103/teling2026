import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatNewsDate, getPublishedNewsBySlug } from "@/lib/news/public";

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

  return (
    <main className="flex-1">
      <article className="mx-auto w-full max-w-3xl px-4 py-10 lg:px-6 lg:py-14">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {item.brand}
          {item.publishedAt ? ` · ${formatNewsDate(item.publishedAt)}` : null}
        </p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-black sm:text-4xl">
          {item.title}
        </h1>
        {/* Summary only when full body is missing — otherwise it duplicates the article lead. */}
        {!item.bodyHtml && item.summary ? (
          <p className="mt-4 text-lg text-black/75">{item.summary}</p>
        ) : null}
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            className="mt-8 w-full rounded-xl border border-slate-200 object-cover"
          />
        ) : null}

        {item.bodyHtml ? (
          <div
            className="news-article-body mt-8 space-y-4 text-base leading-relaxed text-black/90 [&_a]:underline [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-bold [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-lg [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6"
            dangerouslySetInnerHTML={{ __html: item.bodyHtml }}
          />
        ) : (
          <p className="mt-8 text-slate-600">
            Текст статьи ещё не загружен. Запустите синхронизацию в админке.
          </p>
        )}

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
