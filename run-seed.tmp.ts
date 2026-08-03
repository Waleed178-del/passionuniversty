import { createClient } from "@supabase/supabase-js";
import { seedDemoData } from "@/lib/seed-demo.server";
const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
seedDemoData(admin as never).then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => { console.error("SEED FAILED:", e?.message ?? e, e?.details ?? "", e?.hint ?? ""); process.exit(1); });
