import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { FileUpload } from "@/components/common/FileUpload";
import { AVATAR_BUCKET } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MobileAppDownloadCard } from "@/components/common/MobileAppRelease";
import { MfaSettingsCard } from "@/components/auth/MfaSettingsCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import {
  MyChangeRequests,
  RequestFieldChangeDialog,
} from "@/components/profile/ProfileChangeRequests";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { buildExportFilename } from "@/lib/gdpr";
import { exportMyData, requestAccountErasure } from "@/lib/gdpr.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: SettingsPage,
});

function SettingsPage() {
  const { t } = useTranslation();
  const { hasRole } = useAuth();
  const isAdmin = hasRole("super_admin");

  return (
    <>
      <PageHeader title={t("nav.settings")} description={t("settings.subtitle")} />
      <Tabs defaultValue="profile" className="mt-4">
        <TabsList>
          <TabsTrigger value="profile">{t("settings.profile")}</TabsTrigger>
          <TabsTrigger value="prefs">{t("settings.preferences")}</TabsTrigger>
          <TabsTrigger value="app">{t("settings.mobileApp", { defaultValue: "Mobile app" })}</TabsTrigger>
          {isAdmin && <TabsTrigger value="terms">{t("settings.terms")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="profile" className="mt-4">
          <ProfileCard />
        </TabsContent>
        <TabsContent value="prefs" className="mt-4">
          <PreferencesCard />
        </TabsContent>
        <TabsContent value="app" className="mt-4">
          <MobileAppDownloadCard />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="terms" className="mt-4">
            <TermsCard />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

function ProfileCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState("");

  const { data: profile } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!profile) return;
    setNameAr(profile.full_name_ar ?? "");
    setNameEn(profile.full_name_en ?? "");
    setPhone(profile.phone ?? "");
    setAvatar(profile.avatar_url ?? "");
  }, [profile]);

  // Legal names, email and mobile phone are locked by the database: they only
  // change through an approved data-change request, so this form saves the
  // avatar only.
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({
          avatar_url: avatar || null,
        })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("settings.saved"));
      qc.invalidateQueries({ queryKey: ["my-profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // MFA is no longer a profile flag the browser can flip: enrollment happens in
  // MfaSettingsCard against Supabase Auth, and the flag is mirrored server-side.

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.profile")}</CardTitle>
        </CardHeader>
        <CardContent className="grid max-w-2xl gap-4">
          <p className="text-sm text-muted-foreground">{t("dcr.lockedHint")}</p>
          <div>
            <Label>{t("common.email")}</Label>
            <Input value={profile?.email ?? user?.email ?? ""} disabled />
            <RequestFieldChangeDialog
              field="email"
              currentValue={profile?.email ?? user?.email ?? ""}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>{t("settings.nameAr")}</Label>
              <Input value={nameAr} disabled />
              <RequestFieldChangeDialog field="full_name_ar" currentValue={nameAr} />
            </div>
            <div>
              <Label>{t("settings.nameEn")}</Label>
              <Input value={nameEn} disabled />
              <RequestFieldChangeDialog field="full_name_en" currentValue={nameEn} />
            </div>
          </div>
          <div>
            <Label>{t("settings.phone")}</Label>
            <Input value={phone} disabled />
            <RequestFieldChangeDialog field="phone" currentValue={phone} />
          </div>
          <div>
            <Label>{t("settings.avatar")}</Label>
            <FileUpload
              bucket={AVATAR_BUCKET}
              folder={`${user?.id}`}
              value={avatar}
              onChange={setAvatar}
              accept="image/*"
            />
          </div>
          <MfaSettingsCard />

          <div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {t("common.save")}
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dcr.myRequests")}</CardTitle>
        </CardHeader>
        <CardContent>
          <MyChangeRequests />
        </CardContent>
      </Card>
      <PrivacyCard />
    </div>
  );
}

/** Self-service GDPR surfaces: data export and staff-approved erasure. */
function PrivacyCard() {
  const { t } = useTranslation();
  const runExport = useServerFn(exportMyData);
  const runErasure = useServerFn(requestAccountErasure);

  const download = useMutation({
    mutationFn: async () => {
      const bundle = await runExport();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildExportFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => toast.success(t("privacy.exportReady")),
    onError: (e: Error) => toast.error(e.message),
  });

  const erasure = useMutation({
    mutationFn: () => runErasure({ data: {} }),
    onSuccess: () => toast.success(t("privacy.erasureRequested")),
    onError: (e: Error) =>
      toast.error(
        e.message === "invalid_input" ? t("privacy.erasurePending") : t("privacy.erasureGeneric"),
      ),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("privacy.title")}</CardTitle>
      </CardHeader>
      <CardContent className="grid max-w-2xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
          <div>
            <p className="text-sm font-medium">{t("privacy.exportTitle")}</p>
            <p className="text-xs text-muted-foreground">{t("privacy.exportHint")}</p>
          </div>
          <Button
            variant="outline"
            onClick={() => download.mutate()}
            disabled={download.isPending}
          >
            {t("privacy.exportTitle")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
          <div>
            <p className="text-sm font-medium">{t("privacy.erasureTitle")}</p>
            <p className="text-xs text-muted-foreground">{t("privacy.erasureHint")}</p>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={erasure.isPending}>
                {t("privacy.erasureTitle")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("privacy.erasureTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("privacy.erasureConfirm")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => erasure.mutate()}>
                  {t("privacy.erasureTitle")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

function PreferencesCard() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.preferences")}</CardTitle>
      </CardHeader>
      <CardContent className="flex max-w-2xl flex-col gap-4">
        <div className="flex items-center justify-between rounded-md border border-border p-3">
          <span className="text-sm font-medium">{t("common.language")}</span>
          <LanguageToggle />
        </div>
        <div className="flex items-center justify-between rounded-md border border-border p-3">
          <span className="text-sm font-medium">{t("common.theme")}</span>
          <ThemeToggle />
        </div>
      </CardContent>
    </Card>
  );
}

function TermsCard() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const qc = useQueryClient();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const { data: terms = [] } = useQuery({
    queryKey: ["academic-terms-admin"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("*")
        .order("start_date", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await db("academic_terms").insert({
        name_ar: nameAr,
        name_en: nameEn,
        start_date: start,
        end_date: end,
        is_active: false,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNameAr("");
      setNameEn("");
      setStart("");
      setEnd("");
      toast.success(t("settings.saved"));
      qc.invalidateQueries({ queryKey: ["academic-terms-admin"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from("academic_terms")
        .update({ is_active: active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["academic-terms-admin"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.terms")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-5">
          <Input
            placeholder={t("settings.nameAr")}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
          />
          <Input
            placeholder={t("settings.nameEn")}
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
          />
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          <Button
            onClick={() => create.mutate()}
            disabled={!nameAr || !nameEn || !start || !end || create.isPending}
          >
            <Plus className="me-2 h-4 w-4" />
            {t("common.save")}
          </Button>
        </div>
        <div className="divide-y divide-border rounded-md border border-border">
          {terms.map((term) => (
            <div key={term.id} className="flex items-center justify-between p-3 text-sm">
              <div>
                <p className="font-medium">{isAr ? term.name_ar : term.name_en}</p>
                <p className="text-xs text-muted-foreground">
                  {term.start_date} → {term.end_date}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("settings.active")}</span>
                <Switch
                  checked={term.is_active}
                  onCheckedChange={(v) => toggle.mutate({ id: term.id, active: v })}
                />
              </div>
            </div>
          ))}
          {terms.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">{t("empty.title")}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
