import Link from "next/link";
import type { NewsItem } from "@/lib/types";
import { getNewsCardImage } from "@/lib/news/card-image";
import { formatNewsDate } from "@/lib/news/format";
import { newsPath } from "@/lib/news/slug";

type NewsCardVariant = "teaser" | "list";

export function NewsCard({
  item,
  variant = "list",
}: {
  item: NewsItem;
  variant?: NewsCardVariant;
}) {
  const imageSrc = getNewsCardImage(item);
  const isList = variant === "list";

  return (
    <Link
      href={newsPath(item)}
      title={item.title}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      {/* Inline aspectRatio: project CSS has no Tailwind aspect-* utilities.
          Contain (not cover): manufacturer art varies — banners, packshots, logos —
          so we letterbox instead of cropping faces/products out of frame. */}
      <div
        className="relative w-full shrink-0 overflow-hidden bg-slate-100"
        style={{ aspectRatio: "16 / 9" }}
      >
        <NewsCardImage src={imageSrc} />
      </div>

      <div className={`flex flex-1 flex-col ${isList ? "p-5 sm:p-6" : "p-4"}`}>
        <NewsCardMeta item={item} />
        {isList ? (
          <>
            <h2 className="mt-2 line-clamp-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {item.title}
            </h2>
            {item.summary ? (
              <p className="mt-3 line-clamp-2 text-sm text-slate-600 sm:text-base">
                {item.summary}
              </p>
            ) : null}
          </>
        ) : (
          <h3 className="mt-1 line-clamp-2 text-base font-semibold text-slate-900">
            {item.title}
          </h3>
        )}
      </div>
    </Link>
  );
}

function NewsCardMeta({ item }: { item: NewsItem }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
      {item.brand}
      {item.publishedAt ? ` · ${formatNewsDate(item.publishedAt)}` : null}
    </p>
  );
}

function NewsCardImage({ src }: { src: string | null }) {
  if (!src) {
    return (
      <div className="flex h-full min-h-[10rem] items-center justify-center text-sm text-slate-400">
        Новость
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{ padding: "0.75rem" }}
    >
      {/* External manufacturer CDNs — plain img avoids next/image host allowlist churn. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="object-contain object-center"
        style={{ maxHeight: "100%", maxWidth: "100%" }}
        loading="lazy"
      />
    </div>
  );
}
