import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { cmsPageSchema, type CmsPageValues } from "@/schemas/cms";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { sanitizeRichText } from "@/lib/sanitize";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Pencil } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BlockEditor } from "@/components/cms/BlockEditor";
import { MediaPicker } from "@/components/cms/MediaPicker";

export const Route = createFileRoute("/_authenticated/cms")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CmsPage,
});

const PAGE_TYPES = ["page", "news"] as const;
type PageType = (typeof PAGE_TYPES)[number];

type Page = {
  id: string;
  slug: string;
  type: PageType;
  title_ar: string;
  title_en: string;
  excerpt_ar: string | null;
  excerpt_en: string | null;
  body_ar: string | null;
  body_en: string | null;
  is_published: boolean;
  sort_order: number;
  updated_at: string;
  blocks: unknown;
  featured_media_id: string | null;
};

function CmsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["staff", "super_admin"]);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Page | null>(null);
  const [open, setOpen] = useState(false);

  const { data = [] } = useQuery({
    queryKey: ["cms-pages", canManage],
    // Non-editorial roles must not reach the editor at all; skip the read too.
    enabled: canManage,
    queryFn: async () => {
      const q = supabase.from("cms_pages").select("*").order("updated_at", { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      return data as Page[];
    },
  });


  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("cms_pages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_result, values) => {
      toast.success(t("cms.deleted"));
      qc.invalidateQueries({ queryKey: ["cms-pages"] });
      qc.invalidateQueries({ queryKey: ["cms-page"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePublish = useMutation({
    mutationFn: async (p: Page) => {
      const { error } = await supabase
        .from("cms_pages")
        .update({ is_published: !p.is_published })
        .eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ["cms-pages"] }),
      qc.invalidateQueries({ queryKey: ["cms-page"] }),
    ]),
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canManage) {
    return (
      <>
        <PageHeader title={t("cms.pages")} />
        <EmptyState title={t("errors.forbiddenTitle")} description={t("errors.forbiddenBody")} />
      </>
    );
  }

  return (

    <>
      <PageHeader
        title={t("cms.pages")}
        actions={
          canManage && (
            <Dialog
              open={open}
              onOpenChange={(o) => {
                setOpen(o);
                if (!o) setEditing(null);
              }}
            >
              <DialogTrigger asChild>
                <Button onClick={() => setEditing(null)}>
                  <Plus className="me-2 h-4 w-4" />
                  {t("cms.new")}
                </Button>
              </DialogTrigger>
              <PageDialog
                key={open ? (editing?.id ?? "new") : "closed"}
                page={editing}
                onDone={() => {
                  setOpen(false);
                  setEditing(null);
                }}
              />
            </Dialog>
          )
        }
      />

      {data.length === 0 ? (
        <EmptyState title={t("cms.noPages")} description="" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("cms.slug")}</TableHead>
                  <TableHead>{t("cms.titleAr")}</TableHead>
                  <TableHead>{t("cms.titleEn")}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.slug}</TableCell>
                    <TableCell>{p.title_ar}</TableCell>
                    <TableCell>{p.title_en}</TableCell>
                    <TableCell>
                      <Badge variant={p.is_published ? "default" : "outline"}>
                        {t(p.is_published ? "cms.published" : "cms.draft")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {canManage && (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => togglePublish.mutate(p)}
                          >
                            {t(p.is_published ? "cms.unpublish" : "cms.publish")}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditing(p);
                              setOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              if (confirm(t("cms.confirmDelete"))) remove.mutate(p.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function PageDialog({ page, onDone }: { page: Page | null; onDone: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const form = useForm<CmsPageValues>({
    resolver: zodResolver(cmsPageSchema),
    defaultValues: {
      slug: page?.slug ?? "",
      type: page?.type ?? "page",
      title_ar: page?.title_ar ?? "",
      title_en: page?.title_en ?? "",
      excerpt_ar: page?.excerpt_ar ?? "",
      excerpt_en: page?.excerpt_en ?? "",
      body_ar: page?.body_ar ?? "",
      body_en: page?.body_en ?? "",
      featured_media_id: page?.featured_media_id ?? null,
      is_published: page?.is_published ?? false,
      sort_order: page?.sort_order ?? 0,
    },
    mode: "onSubmit",
  });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = form;

  const save = useMutation({
    mutationFn: async (values: CmsPageValues) => {
      // Bodies are sanitized on write as well as on render, so stored CMS
      // content can never carry executable markup.
      const payload = {
        slug: values.slug,
        type: values.type as Page["type"],
        title_ar: values.title_ar,
        title_en: values.title_en,
        excerpt_ar: values.excerpt_ar || null,
        excerpt_en: values.excerpt_en || null,
        body_ar: sanitizeRichText(values.body_ar ?? "") || null,
        body_en: sanitizeRichText(values.body_en ?? "") || null,
        featured_media_id: values.featured_media_id || null,
        is_published: values.is_published,
        sort_order: values.sort_order,
      };
      if (page) {
        const { error } = await db("cms_pages").update(payload).eq("id", page.id);
        if (error) throw error;
      } else {
        const { error } = await db("cms_pages").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(t("cms.updated"));
      qc.invalidateQueries({ queryKey: ["cms-pages"] });
      qc.invalidateQueries({ queryKey: ["cms-page", values.slug] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const err = (key: keyof CmsPageValues) =>
    errors[key]?.message ? (
      <p className="mt-1 text-xs text-destructive">{t(String(errors[key]?.message))}</p>
    ) : null;

  return (
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{page ? t("sis.edit") : t("cms.new")}</DialogTitle>
      </DialogHeader>
      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">{t("cms.tabDetails")}</TabsTrigger>
          <TabsTrigger value="blocks">{t("cms.tabBlocks")}</TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="mt-4">
          <form
            id="cms-page-form"
            noValidate
            onSubmit={handleSubmit((values) => save.mutate(values))}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cms-slug">{t("cms.slug")}</Label>
                <Input
                  id="cms-slug"
                  placeholder="about-us"
                  {...register("slug", {
                    onChange: (e) =>
                      setValue("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")),
                  })}
                />
                {err("slug")}
              </div>
              <div>
                <Label>{t("cms.type")}</Label>
                <Select
                  value={watch("type")}
                  onValueChange={(v) => setValue("type", v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_TYPES.map((pt) => (
                      <SelectItem key={pt} value={pt}>
                        {t(`cms.pageType.${pt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {err("type")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cms-title-ar">{t("cms.titleAr")}</Label>
                <Input id="cms-title-ar" dir="rtl" {...register("title_ar")} />
                {err("title_ar")}
              </div>
              <div>
                <Label htmlFor="cms-title-en">{t("cms.titleEn")}</Label>
                <Input id="cms-title-en" {...register("title_en")} />
                {err("title_en")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cms-excerpt-ar">{t("cms.excerptAr")}</Label>
                <Textarea id="cms-excerpt-ar" dir="rtl" rows={2} {...register("excerpt_ar")} />
                {err("excerpt_ar")}
              </div>
              <div>
                <Label htmlFor="cms-excerpt-en">{t("cms.excerptEn")}</Label>
                <Textarea id="cms-excerpt-en" rows={2} {...register("excerpt_en")} />
                {err("excerpt_en")}
              </div>
            </div>
            <div>
              <Label htmlFor="cms-body-ar">{t("cms.bodyAr")}</Label>
              <Textarea id="cms-body-ar" dir="rtl" rows={5} {...register("body_ar")} />
              {err("body_ar")}
            </div>
            <div>
              <Label htmlFor="cms-body-en">{t("cms.bodyEn")}</Label>
              <Textarea id="cms-body-en" rows={5} {...register("body_en")} />
              {err("body_en")}
            </div>
            <MediaPicker
              label={t("cms.coverImage")}
              value={watch("featured_media_id") ?? null}
              optional
              onChange={(id) => setValue("featured_media_id", id, { shouldDirty: true })}
            />
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-32">
                <Label htmlFor="cms-sort">{t("cms.sortOrder")}</Label>
                <Input id="cms-sort" type="number" min={0} max={9999} {...register("sort_order")} />
                {err("sort_order")}
              </div>
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input type="checkbox" {...register("is_published")} />
                {t("cms.published")}
              </label>
            </div>
          </form>
        </TabsContent>
        <TabsContent value="blocks" className="mt-4">
          {page ? (
            <BlockEditor pageId={page.id} value={page.blocks} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("cms.blocks.empty")}</p>
          )}
        </TabsContent>
      </Tabs>
      <DialogFooter>
        <Button type="submit" form="cms-page-form" disabled={save.isPending}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
