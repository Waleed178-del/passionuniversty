/**
 * Block list editor for CMS pages.
 *
 * The editor keeps a local document, validates it with the shared Zod schema
 * before it will submit, and saves through `saveCmsBlocks` — the server re-parses
 * the payload, so the client is a convenience layer only.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BLOCK_TYPES,
  cmsBlockDocumentSchema,
  makeBlock,
  parseDocument,
  type CmsBlock,
  type CmsBlockDocument,
  type CmsBlockType,
} from "@/lib/cms-blocks";
import { saveCmsBlocks } from "@/lib/cms-blocks.functions";
import { MediaPicker } from "@/components/cms/MediaPicker";

type Props = { pageId: string; value: unknown };

export function BlockEditor({ pageId, value }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [doc, setDoc] = useState<CmsBlockDocument>(() => parseDocument(value));
  const [adding, setAdding] = useState<CmsBlockType>("rich_text");

  const errors = useMemo(() => {
    const parsed = cmsBlockDocumentSchema.safeParse(doc);
    if (parsed.success) return null;
    return parsed.error.issues.map((i) => i.path.join(".")).slice(0, 6);
  }, [doc]);

  const save = useMutation({
    mutationFn: async () => {
      const parsed = cmsBlockDocumentSchema.parse(doc);
      await saveCmsBlocks({ data: { pageId, document: parsed } });
    },
    onSuccess: () => {
      toast.success(t("cms.blocks.saved"));
      void Promise.all([
        qc.invalidateQueries({ queryKey: ["cms-pages"] }),
        qc.invalidateQueries({ queryKey: ["cms-page"] }),
      ]);
    },
    onError: (e: Error) =>
      toast.error(t(`cms.blocks.error.${e.message}`, t("cms.blocks.error.generic"))),
  });

  const patch = (id: string, next: Partial<CmsBlock>) =>
    setDoc((d) => ({
      ...d,
      blocks: d.blocks.map((b) => (b.id === id ? ({ ...b, ...next } as CmsBlock) : b)),
    }));

  const move = (index: number, delta: number) =>
    setDoc((d) => {
      const blocks = [...d.blocks];
      const target = index + delta;
      if (target < 0 || target >= blocks.length) return d;
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...d, blocks };
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={adding} onValueChange={(v) => setAdding(v as CmsBlockType)}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BLOCK_TYPES.map((bt) => (
              <SelectItem key={bt} value={bt}>
                {t(`cms.blocks.type.${bt}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setDoc((d) => ({ ...d, blocks: [...d.blocks, makeBlock(adding)] }))}
        >
          <Plus className="me-2 h-4 w-4" />
          {t("cms.blocks.add")}
        </Button>
        <Badge variant="secondary">v{doc.version}</Badge>
        <div className="ms-auto flex items-center gap-2">
          {errors ? (
            <span className="text-xs text-destructive">{t("cms.blocks.incomplete")}</span>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={save.isPending || !!errors}
            onClick={() => save.mutate()}
          >
            {save.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {t("cms.blocks.save")}
          </Button>
        </div>
      </div>

      {doc.blocks.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t("cms.blocks.empty")}
        </p>
      ) : (
        doc.blocks.map((block, index) => (
          <Card key={block.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <Badge>{t(`cms.blocks.type.${block.type}`)}</Badge>
                <div className="ms-auto flex gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => move(index, -1)}
                    aria-label={t("cms.blocks.moveUp")}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => move(index, 1)}
                    aria-label={t("cms.blocks.moveDown")}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setDoc((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== block.id) }))
                    }
                    aria-label={t("common.delete")}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
              <BlockFields block={block} onChange={(next) => patch(block.id, next)} />
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function Pair({
  labelAr,
  labelEn,
  ar,
  en,
  onAr,
  onEn,
  multiline,
}: {
  labelAr: string;
  labelEn: string;
  ar: string;
  en: string;
  onAr: (v: string) => void;
  onEn: (v: string) => void;
  multiline?: boolean;
}) {
  const Field = multiline ? Textarea : Input;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <Label>{labelAr}</Label>
        <Field
          dir="rtl"
          value={ar}
          onChange={(e) => onAr(e.target.value)}
          rows={multiline ? 4 : undefined}
        />
      </div>
      <div>
        <Label>{labelEn}</Label>
        <Field value={en} onChange={(e) => onEn(e.target.value)} rows={multiline ? 4 : undefined} />
      </div>
    </div>
  );
}

function BlockFields({
  block,
  onChange,
}: {
  block: CmsBlock;
  onChange: (next: Partial<CmsBlock>) => void;
}) {
  const { t } = useTranslation();

  switch (block.type) {
    case "hero":
      return (
        <div className="space-y-3">
          <Pair
            labelAr={t("cms.blocks.field.eyebrowAr")}
            labelEn={t("cms.blocks.field.eyebrowEn")}
            ar={block.eyebrow_ar ?? ""}
            en={block.eyebrow_en ?? ""}
            onAr={(v) => onChange({ eyebrow_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ eyebrow_en: v } as Partial<CmsBlock>)}
          />
          <Pair
            labelAr={t("cms.titleAr")}
            labelEn={t("cms.titleEn")}
            ar={block.title_ar}
            en={block.title_en}
            onAr={(v) => onChange({ title_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ title_en: v } as Partial<CmsBlock>)}
          />
          <Pair
            labelAr={t("cms.blocks.field.subtitleAr")}
            labelEn={t("cms.blocks.field.subtitleEn")}
            ar={block.subtitle_ar ?? ""}
            en={block.subtitle_en ?? ""}
            onAr={(v) => onChange({ subtitle_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ subtitle_en: v } as Partial<CmsBlock>)}
            multiline
          />
          <MediaPicker
            value={block.media_id ?? null}
            optional
            onChange={(id) => onChange({ media_id: id } as Partial<CmsBlock>)}
          />
        </div>
      );
    case "hero_carousel":
      return (
        <div className="space-y-4">
          {block.slides.map((slide, index) => (
            <div key={slide.id} className="space-y-3 rounded-md border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{t("cms.blocks.slide", { n: index + 1 })}</strong>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={block.slides.length === 1}
                  onClick={() =>
                    onChange({
                      slides: block.slides.filter((item) => item.id !== slide.id),
                    } as Partial<CmsBlock>)
                  }
                  aria-label={t("common.delete")}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
              <Pair
                labelAr={t("cms.titleAr")}
                labelEn={t("cms.titleEn")}
                ar={slide.title_ar}
                en={slide.title_en}
                onAr={(value) =>
                  onChange({
                    slides: block.slides.map((item) =>
                      item.id === slide.id ? { ...item, title_ar: value } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
                onEn={(value) =>
                  onChange({
                    slides: block.slides.map((item) =>
                      item.id === slide.id ? { ...item, title_en: value } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
              />
              <Pair
                labelAr={t("cms.blocks.field.subtitleAr")}
                labelEn={t("cms.blocks.field.subtitleEn")}
                ar={slide.subtitle_ar}
                en={slide.subtitle_en}
                onAr={(value) =>
                  onChange({
                    slides: block.slides.map((item) =>
                      item.id === slide.id ? { ...item, subtitle_ar: value } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
                onEn={(value) =>
                  onChange({
                    slides: block.slides.map((item) =>
                      item.id === slide.id ? { ...item, subtitle_en: value } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
                multiline
              />
              <MediaPicker
                optional
                value={slide.media_id ?? null}
                onChange={(mediaId) =>
                  onChange({
                    slides: block.slides.map((item) =>
                      item.id === slide.id ? { ...item, media_id: mediaId } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
              />
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={block.slides.length >= 8}
            onClick={() =>
              onChange({
                slides: [
                  ...block.slides,
                  {
                    id: crypto.randomUUID(),
                    media_id: null,
                    title_ar: "",
                    title_en: "",
                    subtitle_ar: "",
                    subtitle_en: "",
                  },
                ],
              } as Partial<CmsBlock>)
            }
          >
            <Plus className="me-2 h-4 w-4" />
            {t("cms.blocks.addSlide")}
          </Button>
        </div>
      );
    case "study_tracks":
      return (
        <div className="space-y-4">
          {block.tracks.map((track) => (
            <div key={track.id} className="space-y-3 rounded-md border border-border p-3">
              <strong className="text-sm">{t(`navigator.tabs.${track.id}`)}</strong>
              {track.items.map((entry, entryIndex) => (
                <div key={entry.id} className="space-y-3 rounded-md border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {t("cms.blocks.item", { n: entryIndex + 1 })}
                    </span>
                    {track.items.length > 1 ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={t("common.delete")}
                        onClick={() =>
                          onChange({
                            tracks: block.tracks.map((item) =>
                              item.id === track.id
                                ? {
                                    ...item,
                                    items: item.items.filter(
                                      (candidate) => candidate.id !== entry.id,
                                    ),
                                  }
                                : item,
                            ),
                          } as Partial<CmsBlock>)
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                  <Pair
                    labelAr={t("cms.titleAr")}
                    labelEn={t("cms.titleEn")}
                    ar={entry.name_ar}
                    en={entry.name_en}
                    onAr={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, name_ar: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                    onEn={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, name_en: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                  />
                  <Pair
                    labelAr={t("cms.blocks.field.creditsAr")}
                    labelEn={t("cms.blocks.field.creditsEn")}
                    ar={entry.credits_ar}
                    en={entry.credits_en}
                    onAr={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, credits_ar: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                    onEn={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, credits_en: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                  />
                  <Pair
                    labelAr={t("cms.blocks.field.durationAr")}
                    labelEn={t("cms.blocks.field.durationEn")}
                    ar={entry.duration_ar}
                    en={entry.duration_en}
                    onAr={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, duration_ar: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                    onEn={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, duration_en: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                  />
                  <Pair
                    labelAr={t("cms.blocks.field.noteAr")}
                    labelEn={t("cms.blocks.field.noteEn")}
                    ar={entry.note_ar}
                    en={entry.note_en}
                    onAr={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, note_ar: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                    onEn={(value) =>
                      onChange({
                        tracks: block.tracks.map((item) =>
                          item.id === track.id
                            ? {
                                ...item,
                                items: item.items.map((candidate) =>
                                  candidate.id === entry.id
                                    ? { ...candidate, note_en: value }
                                    : candidate,
                                ),
                              }
                            : item,
                        ),
                      } as Partial<CmsBlock>)
                    }
                    multiline
                  />
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={track.items.length >= 6}
                onClick={() =>
                  onChange({
                    tracks: block.tracks.map((item) =>
                      item.id === track.id
                        ? {
                            ...item,
                            items: [
                              ...item.items,
                              {
                                id: crypto.randomUUID(),
                                name_ar: "",
                                name_en: "",
                                credits_ar: "",
                                credits_en: "",
                                duration_ar: "",
                                duration_en: "",
                                note_ar: "",
                                note_en: "",
                              },
                            ],
                          }
                        : item,
                    ),
                  } as Partial<CmsBlock>)
                }
              >
                <Plus className="me-2 h-4 w-4" />
                {t("cms.blocks.addItem")}
              </Button>
              <MediaPicker
                optional
                value={track.media_id ?? null}
                onChange={(mediaId) =>
                  onChange({
                    tracks: block.tracks.map((item) =>
                      item.id === track.id ? { ...item, media_id: mediaId } : item,
                    ),
                  } as Partial<CmsBlock>)
                }
              />
            </div>
          ))}
        </div>
      );
    case "rich_text":
      return (
        <div className="space-y-3">
          <Pair
            labelAr={t("cms.blocks.field.headingAr")}
            labelEn={t("cms.blocks.field.headingEn")}
            ar={block.heading_ar ?? ""}
            en={block.heading_en ?? ""}
            onAr={(v) => onChange({ heading_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ heading_en: v } as Partial<CmsBlock>)}
          />
          <Pair
            labelAr={t("cms.bodyAr")}
            labelEn={t("cms.bodyEn")}
            ar={block.body_ar}
            en={block.body_en}
            onAr={(v) => onChange({ body_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ body_en: v } as Partial<CmsBlock>)}
            multiline
          />
        </div>
      );
    case "image":
      return (
        <div className="space-y-3">
          <MediaPicker
            value={block.media_id || null}
            onChange={(id) => onChange({ media_id: id ?? "" } as Partial<CmsBlock>)}
          />
          <div className="w-40">
            <Label>{t("cms.blocks.field.layout")}</Label>
            <Select
              value={block.layout}
              onValueChange={(v) => onChange({ layout: v } as Partial<CmsBlock>)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="full">{t("cms.blocks.layout.full")}</SelectItem>
                <SelectItem value="inline">{t("cms.blocks.layout.inline")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      );
    case "list":
      return (
        <div className="space-y-3">
          <Pair
            labelAr={t("cms.blocks.field.headingAr")}
            labelEn={t("cms.blocks.field.headingEn")}
            ar={block.heading_ar ?? ""}
            en={block.heading_en ?? ""}
            onAr={(v) => onChange({ heading_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ heading_en: v } as Partial<CmsBlock>)}
          />
          {block.items.map((item, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <Pair
                  labelAr={t("cms.blocks.field.itemAr")}
                  labelEn={t("cms.blocks.field.itemEn")}
                  ar={item.text_ar}
                  en={item.text_en}
                  onAr={(v) =>
                    onChange({
                      items: block.items.map((x, j) => (j === i ? { ...x, text_ar: v } : x)),
                    } as Partial<CmsBlock>)
                  }
                  onEn={(v) =>
                    onChange({
                      items: block.items.map((x, j) => (j === i ? { ...x, text_en: v } : x)),
                    } as Partial<CmsBlock>)
                  }
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() =>
                  onChange({ items: block.items.filter((_, j) => j !== i) } as Partial<CmsBlock>)
                }
                aria-label={t("common.delete")}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onChange({
                items: [...block.items, { text_ar: "", text_en: "" }],
              } as Partial<CmsBlock>)
            }
          >
            <Plus className="me-2 h-4 w-4" />
            {t("cms.blocks.addItem")}
          </Button>
        </div>
      );
    case "cta":
      return (
        <div className="space-y-3">
          <Pair
            labelAr={t("cms.titleAr")}
            labelEn={t("cms.titleEn")}
            ar={block.title_ar}
            en={block.title_en}
            onAr={(v) => onChange({ title_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ title_en: v } as Partial<CmsBlock>)}
          />
          <Pair
            labelAr={t("cms.blocks.field.labelAr")}
            labelEn={t("cms.blocks.field.labelEn")}
            ar={block.label_ar}
            en={block.label_en}
            onAr={(v) => onChange({ label_ar: v } as Partial<CmsBlock>)}
            onEn={(v) => onChange({ label_en: v } as Partial<CmsBlock>)}
          />
          <div>
            <Label>{t("cms.blocks.field.href")}</Label>
            <Input
              value={block.href}
              placeholder="/admissions-info"
              onChange={(e) => onChange({ href: e.target.value } as Partial<CmsBlock>)}
            />
          </div>
        </div>
      );
  }
}
