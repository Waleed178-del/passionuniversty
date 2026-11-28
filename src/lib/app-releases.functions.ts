/** Signed-in users download the current APK via a short-lived signed URL minted server-side. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getLatestApkDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rel, error } = await context.supabase
      .from("app_releases")
      .select("file_path,version")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error("internal");
    if (!rel) throw new Error("not_found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error: signErr } = await supabaseAdmin.storage
      .from("app-releases")
      .createSignedUrl(rel.file_path, 600, { download: `PIU-${rel.version}.apk` });
    if (signErr || !data) throw new Error("internal");
    return { url: data.signedUrl };
  });
