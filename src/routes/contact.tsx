import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Phone, MapPin, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RichText } from "@/components/common/RichText";
import { CmsBlocks } from "@/components/cms/CmsBlocks";
import { useCmsCover, useCmsPage } from "@/lib/cms";
import { contactSchema, type ContactValues } from "@/schemas/contact";
import { submitContactMessage } from "@/lib/contact.functions";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/contact")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ContactPage,
  head: () => ({
    meta: [
      { title: "Contact — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Contact PIU Syria & Gulf — administrative departments, regional agents, and address in Damascus.",
      },
      { property: "og:title", content: "Contact PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Reach the university's administrative departments and regional agents.",
      },
    ],
  }),
});

type Dept = { name: string; email: string; phone: string };
type Agent = { city: string; phone: string };

function ContactPage() {
  const { t } = useTranslation();
  // CMS ("contact" slug) overrides the hero copy and can prepend prose; the
  // department/agent directories and the form stay bundled and functional.
  const cms = useCmsPage("contact");
  const cover = useCmsCover(cms.page);
  const departments = t("piu.contact.departments", { returnObjects: true }) as Dept[];
  const agents = t("piu.contact.agents", { returnObjects: true }) as Agent[];

  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", subject: "", message: "" },
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = form;
  const msg = (key?: string) => (key ? t(key, { defaultValue: key }) : null);

  const submit = useServerFn(submitContactMessage);
  const onSubmit = handleSubmit(async (values) => {
    // Real delivery: the message is stored server-side (rate-limited per
    // sender) and the success toast only fires on a confirmed server write.
    try {
      await submit({ data: values });
      toast.success(t("contact.sent"));
      reset();
    } catch {
      toast.error(t("common.error", { defaultValue: "Something went wrong" }));
    }
  });

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.contact")}
        title={cms.title ?? t("contact.title")}
        subtitle={cms.excerpt ?? t("contact.sub")}
        imageUrl={cover.url}
        imageAlt={cover.altEn || cover.altAr}
      />

      <CmsBlocks value={cms.blocks} />

      {cms.body ? (
        <section className="bg-paper py-16 text-brand-ink md:py-20">
          <div className="mx-auto max-w-4xl px-6">
            <RichText className="text-base leading-relaxed text-ink" value={cms.body} />
          </div>
        </section>
      ) : null}

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="site-h2">{t("piu.contact.departmentsTitle")}</h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {departments.map((d) => (
              <div key={d.email} className="rounded-2xl bg-surface p-5 ring-1 ring-black/5">
                <div className="text-sm font-bold">{d.name}</div>
                <a
                  href={`mailto:${d.email}`}
                  className="mt-3 flex items-center gap-2 text-sm text-brand-ink hover:underline"
                >
                  <Mail className="h-4 w-4" /> {d.email}
                </a>
                <a
                  href={`tel:${d.phone}`}
                  dir="ltr"
                  className="mt-1 flex items-center gap-2 text-sm text-ink hover:underline"
                >
                  <Phone className="h-4 w-4" /> {d.phone}
                </a>
              </div>
            ))}
          </div>

          <a
            href={`https://wa.me/${t("contact.whatsapp").replace(/\D/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 flex items-center justify-between gap-4 rounded-2xl bg-[#075E54] p-6 text-white transition hover:bg-[#054c44]"
          >
            <span className="flex items-center gap-4">
              <MessageCircle className="h-6 w-6 shrink-0 text-white" />
              <span>
                <span className="block text-xs font-semibold uppercase tracking-wider text-white/70">
                  {t("contact.whatsappLabel")}
                </span>
                <span dir="ltr" className="mt-1 block text-base font-medium">
                  {t("contact.whatsapp")}
                </span>
              </span>
            </span>
            <span className="hidden text-sm font-semibold sm:inline">
              {t("contact.whatsappCta")}
            </span>
          </a>

          <div className="mt-6 flex items-start gap-4 rounded-2xl bg-brand p-6 text-white">
            <MapPin className="mt-1 h-5 w-5 text-white" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/60">
                {t("contact.addrLabel")}
              </div>
              <div className="mt-1 text-base font-medium">{t("piu.contact.address")}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface py-20 text-brand-ink md:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="site-h2">{t("piu.contact.agentsTitle")}</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {agents.map((a, i) => (
              <div
                key={`${a.city}-${i}`}
                className="rounded-xl bg-paper p-4 text-center ring-1 ring-black/5"
              >
                <div className="text-sm font-bold">{a.city}</div>
                <a
                  href={`tel:${a.phone}`}
                  dir="ltr"
                  className="mt-1 block text-xs text-brand-ink hover:underline"
                >
                  {a.phone}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper py-20 text-brand-ink md:py-28">
        <div className="mx-auto max-w-3xl px-6">
          <form
            onSubmit={onSubmit}
            noValidate
            className="space-y-4 rounded-2xl bg-surface p-8 ring-1 ring-black/5"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{t("contact.name")}</Label>
                <Input
                  id="name"
                  autoComplete="name"
                  aria-invalid={!!errors.name}
                  {...register("name")}
                />
                {errors.name ? (
                  <p className="text-xs text-destructive">{msg(errors.name.message)}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t("contact.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-destructive">{msg(errors.email.message)}</p>
                ) : null}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="subject">{t("contact.subject")}</Label>
              <Input id="subject" aria-invalid={!!errors.subject} {...register("subject")} />
              {errors.subject ? (
                <p className="text-xs text-destructive">{msg(errors.subject.message)}</p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="message">{t("contact.message")}</Label>
              <Textarea
                id="message"
                rows={6}
                aria-invalid={!!errors.message}
                {...register("message")}
              />
              {errors.message ? (
                <p className="text-xs text-destructive">{msg(errors.message.message)}</p>
              ) : null}
            </div>
            <Button type="submit" disabled={isSubmitting} variant="brand" className="w-full">
              {isSubmitting ? t("common.loading") : t("contact.send")}
            </Button>
          </form>
        </div>
      </section>
    </PublicShell>
  );
}
