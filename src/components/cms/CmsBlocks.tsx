/**
 * Public renderer for a CMS block document.
 *
 * Rendering is deliberately dumb: it trusts nothing, resolves media through
 * `media_assets` (so alt text is always present) and passes prose through
 * `<RichText />`, the app's only sanitizing renderer.
 */
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { RichText } from "@/components/common/RichText";
import { parseDocument, referencedMediaIds, type CmsBlock } from "@/lib/cms-blocks";
import { useMediaByIds, type MediaAsset } from "@/lib/media";
import { cn } from "@/lib/utils";

type Signed = MediaAsset & { url: string | null };

function pick(ar: string | null | undefined, en: string | null | undefined, isAr: boolean) {
  return (isAr ? ar || en : en || ar) ?? "";
}

function MediaImage({
  asset,
  isAr,
  className,
}: {
  asset: Signed | undefined;
  isAr: boolean;
  className?: string;
}) {
  if (!asset?.url) return null;
  return (
    <figure className={className}>
      <img
        src={asset.url}
        alt={pick(asset.alt_ar, asset.alt_en, isAr)}
        loading="lazy"
        className="w-full rounded-2xl object-cover"
      />
      {asset.caption_ar || asset.caption_en ? (
        <figcaption className="mt-2 text-sm text-ink/80">
          {pick(asset.caption_ar, asset.caption_en, isAr)}
        </figcaption>
      ) : null}
    </figure>
  );
}

function Block({
  block,
  media,
  isAr,
}: {
  block: CmsBlock;
  media: Record<string, Signed>;
  isAr: boolean;
}) {
  switch (block.type) {
    case "hero": {
      const asset = block.media_id ? media[block.media_id] : undefined;
      return (
        <section className="bg-brand py-16 text-white md:py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 md:grid-cols-2">
            <div>
              {block.eyebrow_ar || block.eyebrow_en ? (
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">
                  {pick(block.eyebrow_ar, block.eyebrow_en, isAr)}
                </p>
              ) : null}
              <h2 className="mt-3 site-h2">
                {pick(block.title_ar, block.title_en, isAr)}
              </h2>
              {block.subtitle_ar || block.subtitle_en ? (
                <p className="mt-4 text-base leading-relaxed text-white/80">
                  {pick(block.subtitle_ar, block.subtitle_en, isAr)}
                </p>
              ) : null}
            </div>
            <MediaImage asset={asset} isAr={isAr} />
          </div>
        </section>
      );
    }
    case "rich_text":
      return (
        <section className="bg-paper py-14 text-brand-ink">
          <div className="mx-auto max-w-4xl px-6">
            {block.heading_ar || block.heading_en ? (
              <h2 className="mb-4 text-2xl font-bold">
                {pick(block.heading_ar, block.heading_en, isAr)}
              </h2>
            ) : null}
            <RichText
              className="text-base leading-relaxed text-ink"
              value={pick(block.body_ar, block.body_en, isAr)}
            />
          </div>
        </section>
      );
    case "image": {
      const asset = media[block.media_id];
      return (
        <section className="bg-paper py-10">
          <div className={cn("mx-auto px-6", block.layout === "full" ? "max-w-6xl" : "max-w-3xl")}>
            <MediaImage asset={asset} isAr={isAr} />
          </div>
        </section>
      );
    }
    case "list":
      return (
        <section className="bg-surface py-14 text-brand-ink">
          <div className="mx-auto max-w-4xl px-6">
            {block.heading_ar || block.heading_en ? (
              <h2 className="mb-4 text-2xl font-bold">
                {pick(block.heading_ar, block.heading_en, isAr)}
              </h2>
            ) : null}
            <ul className="space-y-2">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-ink">
                  <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-crimson" />
                  <span>{pick(item.text_ar, item.text_en, isAr)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    case "cta": {
      const label = pick(block.label_ar, block.label_en, isAr);
      const isInternal = block.href.startsWith("/");
      return (
        <section className="border-y border-line bg-surface py-14 text-brand-ink">
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 px-6 text-center">
            <h2 className="text-2xl font-bold">{pick(block.title_ar, block.title_en, isAr)}</h2>
            {isInternal ? (
              <Link
                to={block.href}
                className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white shadow-[var(--shadow-brand-sm)] transition hover:bg-brand-deep"
              >
                {label}
              </Link>
            ) : (
              <a
                href={block.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white shadow-[var(--shadow-brand-sm)] transition hover:bg-brand-deep"
              >
                {label}
              </a>
            )}
          </div>
        </section>
      );
    }
    case "hero_carousel":
    case "study_tracks":
      return null;
  }
}

/** Renders a page's blocks; returns null when the page has none. */
export function CmsBlocks({ value }: { value: unknown }) {
  const { i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const doc = parseDocument(value);
  const ids = referencedMediaIds(doc);
  const { data } = useMediaByIds(ids);
  const media = (data ?? {}) as Record<string, Signed>;

  if (doc.blocks.length === 0) return null;
  return (
    <>
      {doc.blocks.map((b) => (
        <Block key={b.id} block={b} media={media} isAr={isAr} />
      ))}
    </>
  );
}
