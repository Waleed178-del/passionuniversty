/**
 * Transactional email templates.
 *
 * Pure functions: given a template key, a locale and typed variables they return
 * subject + html + text. No I/O, no environment access, so they are unit
 * testable and the sending layer stays the only place that talks to a provider.
 *
 * Every template is bilingual (Arabic first for `ar`, English otherwise) and
 * carries the university branding wrapper.
 */

export type EmailLocale = "ar" | "en";

export type EmailTemplateKey =
  | "account_approved"
  | "account_rejected"
  | "admission_decision"
  | "request_status"
  | "invoice_issued"
  | "invoice_document"
  | "receipt_document"
  | "grades_released"
  | "student_welcome"
  | "application_received"
  | "ops_alert";

export type EmailVars = Record<string, string>;

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

const BRAND = "Passion University";
const BRAND_AR = "جامعة الشغف";

type Copy = {
  subject: { ar: string; en: string };
  heading: { ar: string; en: string };
  body: { ar: string[]; en: string[] };
  cta?: { ar: string; en: string };
};

const COPY: Record<EmailTemplateKey, Copy> = {
  account_approved: {
    subject: {
      ar: "تم تفعيل حسابك - {{role}}",
      en: "Your account is approved - {{role}}",
    },
    heading: { ar: "تم اعتماد حسابك", en: "Your account is approved" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تمت الموافقة على حسابك وتم تفعيله بصفة: {{role}}{{departmentNote}}.",
        "يمكنك الآن تسجيل الدخول والوصول إلى لوحة التحكم الخاصة بك.",
        "{{note}}",
      ],
      en: [
        "Dear {{name}},",
        "Your account has been approved and activated as: {{role}}{{departmentNote}}.",
        "You can now sign in and access your dashboard.",
        "{{note}}",
      ],
    },
    cta: { ar: "الدخول إلى لوحة التحكم", en: "Open my dashboard" },
  },
  account_rejected: {
    subject: { ar: "تحديث على طلب حسابك", en: "Update on your account request" },
    heading: { ar: "قرار بشأن حسابك", en: "Decision on your account" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "لم تتم الموافقة على طلب حسابك في هذه المرحلة.",
        "{{note}}",
        "يمكنك مراجعة حالة الطلب وطلب إعادة النظر من صفحة الحساب.",
      ],
      en: [
        "Dear {{name}},",
        "Your account request was not approved at this stage.",
        "{{note}}",
        "You can review the status and ask for one more review from your account page.",
      ],
    },
    cta: { ar: "عرض حالة الحساب", en: "View account status" },
  },
  admission_decision: {
    subject: { ar: "قرار القبول - {{program}}", en: "Admission decision - {{program}}" },
    heading: { ar: "قرار القبول", en: "Admission decision" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تم تحديث حالة طلب التقديم الخاص بك على برنامج {{program}} إلى: {{status}}.",
        "{{note}}",
      ],
      en: [
        "Dear {{name}},",
        "The status of your application to {{program}} has been updated to: {{status}}.",
        "{{note}}",
      ],
    },
    cta: { ar: "عرض الطلب", en: "View application" },
  },
  request_status: {
    subject: { ar: "تحديث على طلبك: {{title}}", en: "Update on your request: {{title}}" },
    heading: { ar: "تحديث حالة الطلب", en: "Request status update" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        'طلبك "{{title}}" أصبح في الحالة: {{status}} (المرحلة: {{stage}}).',
        "{{note}}",
      ],
      en: [
        "Dear {{name}},",
        'Your request "{{title}}" is now: {{status}} (stage: {{stage}}).',
        "{{note}}",
      ],
    },
    cta: { ar: "عرض الطلب", en: "View request" },
  },
  invoice_issued: {
    subject: { ar: "فاتورة جديدة {{invoiceNumber}}", en: "New invoice {{invoiceNumber}}" },
    heading: { ar: "تم إصدار فاتورة", en: "An invoice was issued" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تم إصدار الفاتورة {{invoiceNumber}} بمبلغ {{amount}} {{currency}}.",
        "تاريخ الاستحقاق: {{dueDate}}.",
      ],
      en: [
        "Dear {{name}},",
        "Invoice {{invoiceNumber}} has been issued for {{amount}} {{currency}}.",
        "Due date: {{dueDate}}.",
      ],
    },
    cta: { ar: "عرض الفواتير", en: "View invoices" },
  },
  invoice_document: {
    subject: { ar: "فاتورتك {{invoiceNumber}}", en: "Your invoice {{invoiceNumber}}" },
    heading: { ar: "نسخة الفاتورة", en: "Invoice copy" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "أُصدرت الفاتورة {{invoiceNumber}} بمبلغ {{amount}} {{currency}}.",
        "يمكنك تنزيل نسخة PDF من صفحة الرسوم في حسابك. الحالة الحالية: {{status}}.",
      ],
      en: [
        "Dear {{name}},",
        "Invoice {{invoiceNumber}} for {{amount}} {{currency}} has been issued.",
        "You can download the PDF copy from the fees page in your account. Current status: {{status}}.",
      ],
    },
    cta: { ar: "عرض الفواتير", en: "View invoices" },
  },
  receipt_document: {
    subject: { ar: "إيصال الدفع {{receiptNumber}}", en: "Payment receipt {{receiptNumber}}" },
    heading: { ar: "تم تأكيد دفعتك", en: "Your payment is confirmed" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تم تأكيد دفعة بمبلغ {{amount}} {{currency}}. الإيصال {{receiptNumber}} متاح بصيغة PDF من صفحة الرسوم في حسابك.",
        "الرصيد بعد الدفع: {{balance}} {{currency}}.",
      ],
      en: [
        "Dear {{name}},",
        "A payment of {{amount}} {{currency}} was confirmed. Receipt {{receiptNumber}} is available as a PDF from the fees page in your account.",
        "Balance after payment: {{balance}} {{currency}}.",
      ],
    },
    cta: { ar: "عرض الرسوم", en: "View fees" },
  },
  grades_released: {
    subject: { ar: "تم نشر الدرجات - {{course}}", en: "Grades released - {{course}}" },
    heading: { ar: "تم نشر الدرجات", en: "Grades released" },
    body: {
      ar: ["عزيزنا {{name}}،", "أصبحت درجات {{assessment}} في مقرر {{course}} متاحة للعرض."],
      en: [
        "Dear {{name}},",
        "Your grades for {{assessment}} in {{course}} are now available to view.",
      ],
    },
    cta: { ar: "عرض الدرجات", en: "View grades" },
  },
  student_welcome: {
    subject: {
      ar: "مرحباً بك في جامعة الشغف - {{studentNumber}}",
      en: "Welcome to Passion University - {{studentNumber}}",
    },
    heading: { ar: "تم إنشاء حسابك الطلابي", en: "Your student account is ready" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تمت الموافقة على طلب تقديمك وتم إنشاء حسابك الطلابي.",
        "رقمك الجامعي: {{studentNumber}}",
        "اسم المستخدم: {{email}}",
        "لأسباب أمنية تم تعيين كلمة مرور مؤقتة عشوائية. الرجاء تعيين كلمة مرورك عبر الرابط أدناه (صالح لفترة محدودة).",
      ],
      en: [
        "Dear {{name}},",
        "Your application has been accepted and your student account has been created.",
        "Student number: {{studentNumber}}",
        "Username: {{email}}",
        "For security a random temporary password was set. Please set your own password using the link below (valid for a limited time).",
      ],
    },
    cta: { ar: "تعيين كلمة المرور", en: "Set my password" },
  },
  ops_alert: {
    subject: {
      ar: "تنبيه تشغيلي: {{alert}}",
      en: "Operations alert: {{alert}}",
    },
    heading: { ar: "تنبيه تشغيلي", en: "Operations alert" },
    body: {
      ar: [
        "تم رصد حالة تستحق المراجعة: {{alert}}.",
        "التفاصيل: {{detail}}",
        "وقت الرصد: {{observedAt}}",
      ],
      en: [
        "A condition worth reviewing was detected: {{alert}}.",
        "Detail: {{detail}}",
        "Observed at: {{observedAt}}",
      ],
    },
    cta: { ar: "فتح لوحة التشغيل", en: "Open the operations board" },
  },
  application_received: {
    subject: {
      ar: "تم استلام طلب تقديمك رقم {{applicationNo}}",
      en: "We received your application #{{applicationNo}}",
    },
    heading: { ar: "تم استلام طلبك", en: "Application received" },
    body: {
      ar: [
        "عزيزنا {{name}}،",
        "تم استلام طلب التقديم الخاص بك ورقمه المرجعي هو {{applicationNo}}.",
        "سيقوم مكتب القبول بمراجعة طلبك والتواصل معك.",
      ],
      en: [
        "Dear {{name}},",
        "Your application has been received. Your reference number is {{applicationNo}}.",
        "The admissions office will review it and get back to you.",
      ],
    },
  },
};

/** Replaces `{{key}}` placeholders; unknown keys collapse to an empty string. */
export function fillTemplate(template: string, vars: EmailVars): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => vars[key] ?? "");
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrap(
  locale: EmailLocale,
  heading: string,
  paragraphs: string[],
  link?: string,
  cta?: string,
) {
  const dir = locale === "ar" ? "rtl" : "ltr";
  const brand = locale === "ar" ? BRAND_AR : BRAND;
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 12px;line-height:1.6">${escapeHtml(p)}</p>`)
    .join("");
  const button =
    link && cta
      ? `<p style="margin:24px 0 0"><a href="${escapeHtml(link)}" style="background:#7c1d2e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escapeHtml(cta)}</a></p>`
      : "";
  return `<!doctype html><html dir="${dir}"><body style="margin:0;background:#f6f5f2;font-family:Segoe UI,Tahoma,Arial,sans-serif;color:#1c1917">
<div style="max-width:600px;margin:0 auto;padding:32px 20px">
  <div style="font-size:14px;letter-spacing:.14em;text-transform:uppercase;color:#7c1d2e;margin-bottom:20px">${escapeHtml(brand)}</div>
  <div style="background:#ffffff;border-radius:14px;padding:28px">
    <h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(heading)}</h1>
    ${body}${button}
  </div>
  <p style="margin:20px 0 0;font-size:12px;color:#78716c">${escapeHtml(brand)}</p>
</div></body></html>`;
}

/** Renders one template. `link` is turned into an absolute CTA when provided. */
export function renderEmail(
  key: EmailTemplateKey,
  locale: EmailLocale,
  vars: EmailVars,
  link?: string,
): RenderedEmail {
  const copy = COPY[key];
  const lang: "ar" | "en" = locale === "ar" ? "ar" : "en";
  const subject = fillTemplate(copy.subject[lang], vars).trim();
  const heading = fillTemplate(copy.heading[lang], vars);
  const paragraphs = copy.body[lang]
    .map((p) => fillTemplate(p, vars).trim())
    .filter((p) => p.length > 0);
  const cta = copy.cta ? fillTemplate(copy.cta[lang], vars) : undefined;
  const text = [heading, "", ...paragraphs, link ? `\n${link}` : ""].join("\n").trim();
  return { subject, html: wrap(lang, heading, paragraphs, link, cta), text };
}
