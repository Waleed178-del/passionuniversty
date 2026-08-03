import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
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

export const Route = createFileRoute("/_authenticated/cms")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CmsPage,
});

type Page = {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  body_ar: string | null;
  body_en: string | null;
  is_published: boolean;
  updated_at: string;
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
    onSuccess: () => {
      toast.success(t("cms.deleted"));
      qc.invalidateQueries({ queryKey: ["cms-pages"] });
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cms-pages"] }),
    onError: (e: Error) => toast.error(e.message),
  });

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
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [titleAr, setTitleAr] = useState(page?.title_ar ?? "");
  const [titleEn, setTitleEn] = useState(page?.title_en ?? "");
  const [bodyAr, setBodyAr] = useState(page?.body_ar ?? "");
  const [bodyEn, setBodyEn] = useState(page?.body_en ?? "");
  const [isPublished, setIsPublished] = useState(page?.is_published ?? false);

  const save = useMutation({
    mutationFn: async () => {
      // Bodies are sanitized on write as well as on render, so stored CMS
      // content can never carry executable markup.
      const payload = {
        slug,
        title_ar: titleAr,
        title_en: titleEn,
        body_ar: sanitizeRichText(bodyAr) || null,
        body_en: sanitizeRichText(bodyEn) || null,
        is_published: isPublished,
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
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{page ? t("sis.edit") : t("cms.new")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>{t("cms.slug")}</Label>
          <Input
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
            placeholder="about-us"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("cms.titleAr")}</Label>
            <Input dir="rtl" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
          </div>
          <div>
            <Label>{t("cms.titleEn")}</Label>
            <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
          </div>
        </div>
        <div>
          <Label>{t("cms.bodyAr")}</Label>
          <Textarea dir="rtl" rows={5} value={bodyAr} onChange={(e) => setBodyAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("cms.bodyEn")}</Label>
          <Textarea rows={5} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
          />
          {t("cms.published")}
        </label>
      </div>
      <DialogFooter>
        <Button
          onClick={() => save.mutate()}
          disabled={!slug || !titleAr || !titleEn || save.isPending}
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
