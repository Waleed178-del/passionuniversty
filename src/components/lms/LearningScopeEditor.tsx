import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LearningScope, type LearningScopeValue } from "./LearningScope";

export function LearningScopeEditor({
  table,
  id,
  courseId,
  initial,
}: {
  table: "course_content" | "assignments";
  id: string;
  courseId: string;
  initial: LearningScopeValue;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initial);
  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .update(value)
        .eq("id", id)
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error("Forbidden");
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: [table === "course_content" ? "course-content" : "assignments", courseId],
      });
      setOpen(false);
      toast.success(t("common.save"));
    },
    onError: () => toast.error(t("common.error")),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t("common.edit")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("common.edit")}</DialogTitle>
        </DialogHeader>
        <LearningScope courseId={courseId} value={value} onChange={setValue} />
        <Button
          onClick={() => save.mutate()}
          disabled={save.isPending || value.target_student_ids?.length === 0}
        >
          {t("common.save")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
