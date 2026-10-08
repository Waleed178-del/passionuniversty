import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Smartphone, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const APP_RELEASES_BUCKET = "app-releases";
const MAX_APK_BYTES = 200 * 1024 * 1024;

function useL() {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  return (a: string, e: string) => (ar ? a : e);
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

function useLatestRelease() {
  return useQuery({
    queryKey: ["app_releases", "latest"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_releases")
        .select("id,version,notes,file_path,file_size,created_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Download card for any signed-in user. */
export function MobileAppDownloadCard() {
  const L = useL();
  const { data: rel, isLoading } = useLatestRelease();
  const [busy, setBusy] = useState(false);

  async function download() {
    if (!rel) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.storage
        .from(APP_RELEASES_BUCKET)
        .createSignedUrl(rel.file_path, 600, { download: `PIU-${rel.version}.apk` });
      if (error || !data) throw error;
      window.location.href = data.signedUrl;
    } catch {
      toast.error(L("تعذّر تنزيل التطبيق", "Could not download the app"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="h-5 w-5" />
          {L("تطبيق الجوال (أندرويد)", "Mobile app (Android)")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : !rel ? (
          <p className="text-muted-foreground">
            {L("لا يوجد إصدار متاح حالياً.", "No version is available yet.")}
          </p>
        ) : (
          <>
            <p>
              {L("الإصدار", "Version")} <strong>{rel.version}</strong> · {mb(rel.file_size)} ·{" "}
              {new Date(rel.created_at).toLocaleDateString()}
            </p>
            {rel.notes && <p className="whitespace-pre-line text-muted-foreground">{rel.notes}</p>}
            <Button onClick={download} disabled={busy}>
              {busy ? (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="me-2 h-4 w-4" />
              )}
              {L("تنزيل التطبيق", "Download app")}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Admin-only uploader: each upload becomes the new current version. */
export function MobileAppReleaseAdmin() {
  const L = useL();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("no_file");
      if (!file.name.toLowerCase().endsWith(".apk")) throw new Error("bad_type");
      if (file.size > MAX_APK_BYTES) throw new Error("too_large");
      const path = `android/${crypto.randomUUID()}.apk`;
      const { error: upErr } = await supabase.storage
        .from(APP_RELEASES_BUCKET)
        .upload(path, file, { contentType: "application/vnd.android.package-archive" });
      if (upErr) throw upErr;
      const { error } = await supabase.from("app_releases").insert({
        version: version.trim(),
        notes: notes.trim() || null,
        file_path: path,
        file_size: file.size,
      });
      if (error) {
        await supabase.storage.from(APP_RELEASES_BUCKET).remove([path]);
        throw error;
      }
    },
    onSuccess: () => {
      toast.success(L("تم رفع الإصدار الجديد", "New version uploaded"));
      setFile(null);
      setVersion("");
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
      qc.invalidateQueries({ queryKey: ["app_releases"] });
    },
    onError: (e) => {
      const m = e instanceof Error ? e.message : "";
      toast.error(
        m === "bad_type"
          ? L("يجب أن يكون الملف بصيغة APK", "The file must be an .apk")
          : m === "too_large"
            ? L("الحد الأقصى 200 ميغابايت", "Maximum size is 200 MB")
            : L("فشل الرفع", "Upload failed"),
      );
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{L("رفع / تحديث تطبيق الجوال", "Upload / update the mobile app")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label>{L("ملف APK", "APK file")}</Label>
            <Input
              ref={fileRef}
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="space-y-1">
            <Label>{L("رقم الإصدار", "Version")}</Label>
            <Input
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.0"
            />
          </div>
          <div className="space-y-1">
            <Label>{L("ملاحظات الإصدار (اختياري)", "Release notes (optional)")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
          <Button
            onClick={() => upload.mutate()}
            disabled={!file || !version.trim() || upload.isPending}
          >
            {upload.isPending ? (
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="me-2 h-4 w-4" />
            )}
            {L("رفع الإصدار", "Upload version")}
          </Button>
        </CardContent>
      </Card>
      <MobileAppDownloadCard />
    </div>
  );
}
