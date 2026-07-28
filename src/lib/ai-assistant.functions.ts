import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type ChatMessage = { role: "user" | "assistant"; content: string };
type Input = { messages: ChatMessage[]; locale: "ar" | "en" };

function tokenize(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
}

export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const v = input as Input;
    if (!v || !Array.isArray(v.messages) || v.messages.length === 0) {
      throw new Error("messages required");
    }
    if (v.locale !== "ar" && v.locale !== "en") throw new Error("bad locale");
    return v;
  })
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");

    const { locale, messages } = data;
    const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";

    // Caller is authenticated (requireSupabaseAuth). Knowledge base reads are
    // restricted by RLS to staff, so grounding runs server-side with a
    // privileged client and only returns derived, non-sensitive snippets.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: kb, error } = await supabaseAdmin
      .from("knowledge_base")
      .select("topic, content_ar, content_en, tags")
      .limit(200);
    if (error) throw error;

    const qTokens = new Set(tokenize(lastUser));
    const scored = (kb ?? [])
      .map((row) => {
        const body = locale === "ar" ? row.content_ar : row.content_en;
        const hay = tokenize(
          `${row.topic ?? ""} ${(row.tags ?? []).join(" ")} ${body ?? ""}`,
        );
        let score = 0;
        for (const t of hay) if (qTokens.has(t)) score += 1;
        return { row, score, body };
      })
      .sort((a, b) => b.score - a.score);

    const top = scored.filter((s) => s.score > 0).slice(0, 6);
    const context_snippets = (top.length > 0 ? top : scored.slice(0, 4))
      .map(
        (s, i) =>
          `[${i + 1}] ${s.row.topic ?? ""}\n${(s.body ?? "").slice(0, 800)}`,
      )
      .join("\n\n");

    const sysAr = `أنت مساعد جامعة PIU الرقمي. أجب بإيجاز ودقة اعتمادًا حصريًا على مقتطفات قاعدة المعرفة التالية عند توفر المعلومة، وإلا فقل بوضوح أنك لا تعلم واقترح التواصل مع الجهة المختصة. اذكر رقم المقتطف [n] عند الاستشهاد.\n\nمقتطفات قاعدة المعرفة:\n${context_snippets}`;
    const sysEn = `You are the PIU University digital assistant. Answer concisely and accurately using ONLY the knowledge-base snippets below when relevant; otherwise say you don't know and suggest contacting the right office. Cite snippets as [n].\n\nKnowledge base snippets:\n${context_snippets}`;

    const body = {
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: locale === "ar" ? sysAr : sysEn },
        ...messages,
      ],
    };

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "custom",
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const text = await resp.text();
      if (resp.status === 429) throw new Error("rate_limited");
      if (resp.status === 402) throw new Error("credits_exhausted");
      throw new Error(`AI gateway error ${resp.status}: ${text.slice(0, 200)}`);
    }

    const json = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const reply = json.choices?.[0]?.message?.content?.trim() ?? "";
    return { reply, sources: top.map((s) => s.row.topic).filter(Boolean) };
  });
