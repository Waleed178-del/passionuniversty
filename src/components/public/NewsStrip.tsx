import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Newspaper } from "lucide-react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { supabase } from "@/integrations/supabase/client";
import { useFormatDate } from "@/lib/format-date";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") {
  gsap.registerPlugin(Flip);
}

const ROTATE_INTERVAL = 6000;

/**
 * Homepage editorial news grid — the newest published `news-*` CMS page is
 * featured large, the next two stack beside it. Renders nothing when there
 * are no posts so the landing page never shows an empty shell.
 *
 * With all 3 posts present, which one is featured rotates automatically
 * every 6s: the 3 cards are one CSS grid (not a big card + a separate
 * small-card list) so any of them can occupy the featured slot, and GSAP's
 * Flip plugin animates the reshuffle — each card's own DOM node just moves
 * and resizes into its new slot rather than swapping content in place.
 * Paused on hover/focus, on tab-hidden, and entirely skipped under
 * `prefers-reduced-motion: reduce`.
 */

type NewsPost = {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  body_ar: string | null;
  body_en: string | null;
  published_at: string | null;
};

type CardRole = "featured" | "small-1" | "small-2";

function toSnippet(value: string, max = 200): string {
  const plain = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}

export function NewsStrip() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const formatDate = useFormatDate();

  const { data } = useQuery({
    queryKey: ["public-news-strip"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_pages")
        .select(
          "id, slug, title_ar, title_en, excerpt_ar, excerpt_en, body_ar, body_en, published_at",
        )
        .eq("is_published", true)
        .like("slug", "news-%")
        .order("slug", { ascending: false })
        .limit(3);
      if (error) throw error;
      return (data ?? []) as NewsPost[];
    },
  });

  const [order, setOrder] = useState<number[]>([0, 1, 2]);
  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const pausedRef = useRef(false);

  // A fresh post list (structurally different data, not just a re-fetch of
  // the same one — react-query keeps the same array reference otherwise)
  // starts the rotation back at its natural order.
  useEffect(() => {
    setOrder([0, 1, 2]);
  }, [data]);

  useEffect(() => {
    if (!data || data.length < 3) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      const el = gridRef.current;
      if (el) {
        flipStateRef.current = Flip.getState(el.querySelectorAll<HTMLElement>("[data-news-card]"));
      }
      // Reversed on purpose: [prev[1], prev[2], prev[0]] pulled the new
      // featured post from the top-left slot, which read as the carousel
      // rotating one way while the featured slot's content advanced from
      // the other. This direction (pulling from the bottom-left slot)
      // matches the on-screen clockwise sweep of the cards themselves.
      setOrder((prev) => [prev[2], prev[0], prev[1]]);
    }, ROTATE_INTERVAL);
    return () => window.clearInterval(id);
  }, [data]);

  useEffect(() => {
    const state = flipStateRef.current;
    if (!state) return;
    flipStateRef.current = null;
    // No `absolute: true` here on purpose: that option pulls the animating
    // elements out to position: absolute for the duration of the tween so
    // siblings can reflow around them, which fights the CSS grid these
    // cards are placed in by grid-column/row-start (the item stops being
    // grid-positioned mid-animation and can be left stranded at the wrong
    // height once it ends). None of the 3 cards ever enter/exit here - they
    // just swap which grid slot they occupy - so a plain relative-position
    // Flip tween is both correct and simpler.
    Flip.from(state, {
      duration: 0.7,
      ease: "power2.inOut",
      nested: true,
    });
  }, [order]);

  if (!data || data.length === 0) return null;

  const localize = (post: NewsPost) => {
    const title = isAr ? post.title_ar : post.title_en;
    const excerptSource =
      (isAr ? post.excerpt_ar : post.excerpt_en) ?? (isAr ? post.body_ar : post.body_en) ?? "";
    // One consistent length regardless of role: the featured slot just
    // relaxes its line-clamp to reveal more of the same text, so a card's
    // content doesn't jump when it rotates into a different-sized slot.
    return { title, excerpt: toSnippet(excerptSource) };
  };

  const roles: CardRole[] = ["featured", "small-1", "small-2"];
  const cards = order
    .filter((idx) => idx < data.length)
    .map((idx, slot) => ({ post: data[idx], role: roles[slot] }));

  return (
    <section aria-labelledby="home-news-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
              {t("landing.newsEyebrow")}
            </div>
            <h2 id="home-news-heading" className="site-h2 text-brand-ink">
              {t("landing.newsTitle")}
            </h2>
            <p className="site-body-lg mt-3 text-ink">{t("landing.newsSub")}</p>
          </div>
          <Link
            to="/news"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink underline-offset-4 hover:underline"
          >
            {t("landing.newsAll")}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>

        <div
          ref={gridRef}
          className="grid grid-cols-1 gap-6 lg:grid-cols-5 lg:grid-rows-2"
          onMouseEnter={() => {
            pausedRef.current = true;
          }}
          onMouseLeave={() => {
            pausedRef.current = false;
          }}
          onFocus={() => {
            pausedRef.current = true;
          }}
          onBlur={() => {
            pausedRef.current = false;
          }}
        >
          {cards.map(({ post, role }) => (
            <NewsCard
              key={post.id}
              post={post}
              role={role}
              localize={localize}
              formatDate={formatDate}
              readMoreLabel={t("landing.newsReadMore")}
              featuredLabel={t("newsGrid.featured")}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function NewsCard({
  post,
  role,
  localize,
  formatDate,
  readMoreLabel,
  featuredLabel,
}: {
  post: NewsPost;
  role: CardRole;
  localize: (post: NewsPost) => { title: string; excerpt: string };
  formatDate: (value: string) => string;
  readMoreLabel: string;
  featuredLabel: string;
}) {
  const featured = role === "featured";
  const p = localize(post);

  return (
    <Link
      to="/news"
      data-news-card
      className={cn(
        "group news-card-transition rounded-2xl",
        featured
          ? "flex flex-col justify-between bg-brand p-8 text-white shadow-[var(--shadow-brand-md)] hover:bg-brand-deep lg:col-span-3 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-[320px]"
          : "flex items-start gap-4 border border-line bg-paper p-6 lg:col-span-2",
        role === "small-1" && "lg:col-start-4 lg:row-start-1",
        role === "small-2" && "lg:col-start-4 lg:row-start-2",
      )}
    >
      {featured ? (
        <>
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full border border-white/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]">
                {featuredLabel}
              </span>
              {post.published_at ? (
                <time className="text-xs text-white/80" dateTime={post.published_at}>
                  {formatDate(post.published_at)}
                </time>
              ) : null}
            </div>
            <h3 className="mt-6 text-2xl font-bold leading-snug md:text-3xl">{p.title}</h3>
            {p.excerpt ? (
              <p className="mt-4 line-clamp-4 text-base leading-7 text-white/85">{p.excerpt}</p>
            ) : null}
          </div>
          <span className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-crimson-soft group-hover:underline">
            {readMoreLabel}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </span>
        </>
      ) : (
        <>
          <DualToneIcon icon={Newspaper} />
          <div className="min-w-0">
            {post.published_at ? (
              <time className="text-xs text-ink/80" dateTime={post.published_at}>
                {formatDate(post.published_at)}
              </time>
            ) : null}
            <h3 className="mt-1 text-lg font-bold leading-snug text-brand-ink">{p.title}</h3>
            {p.excerpt ? (
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink">{p.excerpt}</p>
            ) : null}
          </div>
        </>
      )}
    </Link>
  );
}
