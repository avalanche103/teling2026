import Link from "next/link";
import type { NewsItem } from "@/lib/types";
import { NewsTeaserCarousel } from "@/components/news/NewsTeaserCarousel";

export function NewsTeaser({ items }: { items: NewsItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 lg:px-6">
      <h2 className="mb-6 text-2xl font-black tracking-tight text-black">
        <Link href="/news" className="transition hover:text-slate-700">
          Новости
        </Link>
      </h2>

      <NewsTeaserCarousel items={items} />
    </section>
  );
}
