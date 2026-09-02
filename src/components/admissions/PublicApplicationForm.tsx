/**
 * Account-free public application form.
 *
 * A prospect submits without signing up: the row lands in `admissions` as a
 * lead. No account, no student record — those only appear if the admissions
 * desk provisions the applicant later.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPublicApplication } from "@/lib/admissions-crm.functions";
import {
  ApplicationFields,
  draftIsComplete,
  draftPayload,
  emptyDraft,
  type ApplicationDraft,
} from "@/components/admissions/ApplicationFields";

type Named = { id: string; name_ar: string; name_en: string };

export function PublicApplicationForm() {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ApplicationDraft>(emptyDraft);
  const [reference, setReference] = useState<number | null>(null);
  const submitFn = useServerFn(submitPublicApplication);

  const { data: programs = [] } = useQuery({
    queryKey: ["public-programs-lite"],
    queryFn: async () =>
      ((await supabase.from("programs").select("id,name_ar,name_en").order("name_en")).data ??
        []) as Named[],
  });
  const { data: terms = [] } = useQuery({
    queryKey: ["public-terms-lite"],
    queryFn: async () =>
      ((
        await supabase
          .from("academic_terms")
          .select("id,name_ar,name_en")
          .order("start_date", { ascending: false })
      ).data ?? []) as Named[],
  });

  const submit = useMutation({
    mutationFn: () => submitFn({ data: draftPayload(draft) }),
    onSuccess: (result: { applicationNo?: number }) => {
      setReference(result?.applicationNo ?? null);
      setDraft(emptyDraft);
      toast.success(t("crm.publicSubmitted"));
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  if (reference !== null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("crm.publicThanksTitle")}</CardTitle>
          <CardDescription>{t("crm.publicThanksBody", { no: reference })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => setReference(null)}>
            {t("crm.publicAnother")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("crm.publicTitle")}</CardTitle>
        <CardDescription>{t("crm.publicIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ApplicationFields
          value={draft}
          onChange={setDraft}
          programs={programs}
          terms={terms}
        />
        <Button
          className="w-full sm:w-auto"
          disabled={submit.isPending || !draftIsComplete(draft)}
          onClick={() => submit.mutate()}
        >
          {t("crm.publicSubmit")}
        </Button>
      </CardContent>
    </Card>
  );
}
