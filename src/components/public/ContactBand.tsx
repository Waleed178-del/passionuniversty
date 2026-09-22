import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WHATSAPP_CONTACT } from "@/lib/public-links";

/**
 * Authoritative "contact us" call to action rendered once in the public shell,
 * directly above the footer, so every public route carries it.
 */
export function ContactBand() {
  const { t } = useTranslation();
  const phone = t("publicFooter.phone");
  const email = t("publicFooter.email");

  const items = [
    {
      key: "phone",
      href: `tel:${phone.replace(/[^+\d]/g, "")}`,
      icon: Phone,
      label: t("contactBand.phone"),
      value: phone,
      external: false,
    },
    {
      key: "email",
      href: `mailto:${email}`,
      icon: Mail,
      label: t("contactBand.email"),
      value: email,
      external: false,
    },
    {
      key: "whatsapp",
      href: WHATSAPP_CONTACT.chatUrl,
      icon: MessageCircle,
      label: t("contactBand.whatsapp"),
      value: WHATSAPP_CONTACT.phone,
      external: true,
    },
  ] as const;

  return (
    <section aria-labelledby="contact-band-title" className="border-t border-line bg-surface">
      <div className="site-container py-10 md:py-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 id="contact-band-title" className="text-xl font-bold text-brand-ink md:text-2xl">
              {t("footer.contact")}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-7 text-ink/80">
              {t("contactBand.subtitle")}
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-3 lg:min-w-[34rem]">
            {items.map((i) => (
              <li key={i.key}>
                <a
                  href={i.href}
                  {...(i.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3 transition-colors hover:border-brand/40 hover:bg-brand/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <i.icon className="h-5 w-5 shrink-0 text-crimson" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink/60">
                      {i.label}
                    </span>
                    <span className="block truncate text-sm font-medium text-brand-ink" dir="ltr">
                      {i.value}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <Button asChild variant="brand" size="cta" className="shrink-0">
            <Link to="/contact">{t("contactBand.cta")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
