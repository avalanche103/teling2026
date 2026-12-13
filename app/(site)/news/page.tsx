import type { Metadata } from "next";
import { NewsCard } from "@/components/news/NewsCard";
import { getPublishedNews } from "@/lib/news/public";

/** Mutable data/news.json — must not bake list into Full Route Cache. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Новости | Телинг групп",
  description:
    "Новости и пресс-релизы производителей телекоммуникационного оборудования: MOXA, D-Link, EXFO и других.",
};

export default async function NewsPage() {
  const items = await getPublishedNews();

  return (
    <main className="flex-1">
      <section className="border-b border-slate-300 bg-slate-900 text-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-10 lg:px-6 lg:py-12">
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Новости</h1>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-6 lg:py-10">
        {items.length === 0 ? (
          <p className="text-slate-600">Пока нет опубликованных новостей.</p>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 md:gap-6">
            {items.map((item) => (
              <NewsCard key={item.id} item={item} variant="list" />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
