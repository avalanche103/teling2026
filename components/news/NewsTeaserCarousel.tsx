"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { NewsItem } from "@/lib/types";
import { NewsCard } from "@/components/news/NewsCard";

const GAP_PX = 16;

export function NewsTeaserCarousel({ items }: { items: NewsItem[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [slideWidth, setSlideWidth] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  const updateEdges = useCallback(() => {
    const node = scrollerRef.current;
    if (!node) return;
    const max = node.scrollWidth - node.clientWidth;
    setCanPrev(node.scrollLeft > 4);
    setCanNext(max > 4 && node.scrollLeft < max - 4);
  }, []);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const visible = el.clientWidth;
    const desktop = visible >= 768;
    setIsDesktop(desktop);

    // Mobile: ~1.15 cards; md+: exactly 3 with gaps.
    const columns = desktop ? 3 : 1.15;
    const gaps = Math.max(0, Math.ceil(columns) - 1);
    const width = Math.max(240, (visible - GAP_PX * gaps) / columns);
    setSlideWidth(width);

    requestAnimationFrame(updateEdges);
  }, [updateEdges]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", updateEdges, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", updateEdges);
      ro.disconnect();
    };
  }, [measure, updateEdges, items.length]);

  function scrollByCard(direction: -1 | 1) {
    const el = scrollerRef.current;
    if (!el || !slideWidth) return;
    el.scrollBy({ left: direction * (slideWidth + GAP_PX), behavior: "smooth" });
  }

  const arrowBase: CSSProperties = {
    position: "absolute",
    top: "50%",
    zIndex: 20,
    display: isDesktop ? "flex" : "none",
    alignItems: "center",
    justifyContent: "center",
    width: 40,
    height: 40,
    marginTop: -20,
    borderRadius: 9999,
    border: "1px solid #e2e8f0",
    background: "#fff",
    color: "#1e293b",
    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
    cursor: "pointer",
    transition: "opacity 150ms, background 150ms",
  };

  return (
    <div style={{ position: "relative" }}>
      <style
        dangerouslySetInnerHTML={{
          __html: "[data-news-scroller]::-webkit-scrollbar{display:none}",
        }}
      />

      <button
        type="button"
        aria-label="К более новым"
        onClick={() => scrollByCard(-1)}
        disabled={!canPrev}
        style={{
          ...arrowBase,
          left: 0,
          transform: "translateX(-50%)",
          opacity: canPrev ? 1 : 0,
          pointerEvents: canPrev ? "auto" : "none",
        }}
      >
        <ChevronLeft style={{ width: 20, height: 20 }} />
      </button>
      <button
        type="button"
        aria-label="К более ранним"
        onClick={() => scrollByCard(1)}
        disabled={!canNext}
        style={{
          ...arrowBase,
          right: 0,
          transform: "translateX(50%)",
          opacity: canNext ? 1 : 0,
          pointerEvents: canNext ? "auto" : "none",
        }}
      >
        <ChevronRight style={{ width: 20, height: 20 }} />
      </button>

      <div
        ref={scrollerRef}
        data-news-scroller
        style={{
          display: "flex",
          gap: GAP_PX,
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollBehavior: "smooth",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        {items.map((item) => (
          <div
            key={item.id}
            data-news-slide
            style={{
              flex: "0 0 auto",
              width: slideWidth ? `${Math.round(slideWidth)}px` : "85%",
              maxWidth: "100%",
              scrollSnapAlign: "start",
            }}
          >
            <NewsCard item={item} variant="teaser" />
          </div>
        ))}
      </div>
    </div>
  );
}
