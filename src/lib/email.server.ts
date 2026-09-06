/**
 * Transactional email dispatch.
 *
 * Single seam for every outgoing email. Callers never talk to a provider: they
 * describe the event, and this module renders the branded bilingual template,
 * writes an `email_outbox` row (the durable record), and sends it when a sender
 * domain is configured.
 *
 * Delivery runs through Lovable's managed email API from the verified sender
 * subdomain `notify.piu-syr.education`; retries, rate limits, suppression and
 * unsubscribe are handled there. When no send credential is present the row is
 * stored with status `skipped` and sending switches on with no code change.

 *
 * Emails never replace the in-app notification: `notifyAndEmail` writes both,
 * and an email failure never fails the caller's business operation.
 */
import {
  renderEmail,
  type EmailLocale,
  type EmailTemplateKey,
  type EmailVars,
} from "@/lib/email-templates";

type Admin = {
  from: (table: string) => any;
  auth: { admin: { getUserById: (id: string) => Promise<{ data: { user: any } | null }> } };
};

const SITE_FALLBACK = "https://passionuniversty.lovable.app";

function siteUrl(): string {
  return (process.env["PUBLIC_SITE_URL"] || SITE_FALLBACK).replace(/\/$/, "");
}

function absolute(link?: string): string | undefined {
  if (!link) return undefined;
  if (/^https?:\/\//.test(link)) return link;
  return `${siteUrl()}${link.startsWith("/") ? "" : "/"}${link}`;
}

/** Display name for greetings; falls back to a neutral greeting. */
export async function recipientName(admin: Admin, userId: string): Promise<string> {
  const { data } = await admin
    .from("profiles")
    .select("full_name_en, full_name_ar")
    .eq("id", userId)
    .maybeSingle();
  return (data?.full_name_en || data?.full_name_ar || "student") as string;
}

export type Recipient = {
  userId?: string | null;
  email?: string | null;
  locale?: EmailLocale;
};

/** Resolves the recipient address and preferred locale from the auth user. */
async function resolveRecipient(admin: Admin, r: Recipient): Promise<Recipient | null> {
  if (r.email) return { ...r, locale: r.locale ?? "en" };
  if (!r.userId) return null;
  try {
    const { data } = await admin.auth.admin.getUserById(r.userId);
    const email = data?.user?.email as string | undefined;
    if (!email) return null;
    const metaLocale = data?.user?.user_metadata?.locale;
    const locale: EmailLocale = r.locale ?? (metaLocale === "ar" ? "ar" : "en");
    return { userId: r.userId, email, locale };
  } catch {
    return null;
  }
}

/** Base64-encoded file delivered alongside the email. */
export type EmailAttachment = { filename: string; base64: string };

const SITE_NAME = "Passion International University";
/** Verified sender subdomain delegated for outgoing mail. */
const SENDER_DOMAIN = "notify.piu-syr.education";
/** Domain shown in the From: header. */
const FROM_DOMAIN = "piu-syr.education";

async function send(
  subject: string,
  html: string,
  text: string,
  to: string,
  idempotencyKey?: string,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { ok: false, error: "no_sender_domain" };
  try {
    const { sendLovableEmail } = await import("@lovable.dev/email-js");
    const res = await sendLovableEmail(
      {
        to,
        from: `${SITE_NAME} <noreply@${FROM_DOMAIN}>`,
        sender_domain: SENDER_DOMAIN,
        subject,
        html,
        text,
        purpose: "transactional",
        idempotency_key: idempotencyKey ?? crypto.randomUUID(),
      },
      { apiKey, sendUrl: process.env["LOVABLE_SEND_URL"] },
    );
    return { ok: true, id: res.message_id };
  } catch (error) {
    const { EmailAPIError } = await import("@lovable.dev/email-js");
    if (error instanceof EmailAPIError) {
      // A suppressed recipient (earlier bounce, complaint or unsubscribe) is an
      // expected outcome, never an error to retry around.
      return { ok: false, error: error.code ?? `http_${error.status}` };
    }
    return { ok: false, error: error instanceof Error ? error.message : "send_failed" };
  }
}


/**
 * Renders, records and (when possible) sends one transactional email.
 * Returns the outbox status; never throws.
 */
export async function dispatchEmail(
  admin: Admin,
  args: {
    to: Recipient;
    template: EmailTemplateKey;
    vars: EmailVars;
    link?: string;
    /** Dedupes retries of the same logical send. */
    idempotencyKey?: string;
    /**
     * Kept for callers that used to attach a PDF. Managed delivery carries no
     * attachments, so documents are linked from the email body instead.
     */
    attachments?: EmailAttachment[];
  },

): Promise<{ status: "sent" | "skipped" | "failed"; reason?: string }> {
  try {
    const to = await resolveRecipient(admin, args.to);
    if (!to?.email) return { status: "skipped", reason: "no_address" };

    const locale: EmailLocale = to.locale ?? "en";
    const link = absolute(args.link);
    const rendered = renderEmail(args.template, locale, args.vars, link);

    const result = await send(
      rendered.subject,
      rendered.html,
      rendered.text,
      to.email,
      args.idempotencyKey,
    );

    const status = result.ok ? "sent" : result.error === "no_sender_domain" ? "skipped" : "failed";

    await admin.from("email_outbox").insert({
      to_email: to.email,
      to_user_id: to.userId ?? null,
      template: args.template,
      locale,
      subject: rendered.subject,
      html_body: rendered.html,
      text_body: rendered.text,
      status,
      error: result.ok ? null : (result.error ?? null),
      provider_message_id: result.id ?? null,
      sent_at: result.ok ? new Date().toISOString() : null,
    });

    return { status, reason: result.error };
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : "unknown" };
  }
}

/**
 * Writes the in-app notification and the matching email in one call.
 * The notification is the source of truth for the UI; the email is best effort.
 */
export async function notifyAndEmail(
  admin: Admin,
  args: {
    userId: string | null;
    sourceSystem: string;
    title: string;
    message: string;
    link: string;
    template: EmailTemplateKey;
    vars: EmailVars;
  },
): Promise<void> {
  if (!args.userId) return;
  const vars = { ...args.vars };
  if (!vars.name) vars.name = await recipientName(admin, args.userId);
  await admin.from("notifications").insert({
    user_id: args.userId,
    source_system: args.sourceSystem,
    title: args.title,
    message: args.message,
    link: args.link,
  });
  await dispatchEmail(admin, {
    to: { userId: args.userId },
    template: args.template,
    vars,
    link: args.link,
  });
}
