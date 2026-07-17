import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Mail, Phone, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
  head: () => ({
    meta: [
      { title: "Contact — PIU Syria & Gulf" },
      {
        name: "description",
        content: "Contact Passion International University Syria & Gulf — locations, phone, and email.",
      },
      { property: "og:title", content: "Contact PIU Syria & Gulf" },
      {
        property: "og:description",
        content: "Reach admissions, student services, and campus offices at PIU Syria & Gulf.",
      },
    ],
  }),
});

function ContactPage() {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSending(true);
    setTimeout(() => {
      setSending(false);
      toast.success(t("contact.sent"));
      (e.target as HTMLFormElement).reset();
    }, 600);
  };

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.contact")}
        title={t("contact.title")}
        subtitle={t("contact.sub")}
      />

      <section className="bg-white py-20 text-[#0b1226] md:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-6">
            <InfoRow icon={<Mail className="h-5 w-5" />} label={t("contact.emailLabel")} value="info@piu.edu" />
            <InfoRow icon={<Phone className="h-5 w-5" />} label={t("contact.phoneLabel")} value="+963 11 000 0000" />
            <InfoRow icon={<MapPin className="h-5 w-5" />} label={t("contact.addrLabel")} value={t("contact.addrValue")} />

            <div className="mt-6 rounded-2xl bg-[#f6f4ef] p-6">
              <h3 className="font-bold">{t("contact.hoursTitle")}</h3>
              <p className="mt-2 text-sm text-[#0b1226]/70">{t("contact.hoursBody")}</p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="lg:col-span-3 space-y-4 rounded-2xl bg-[#f6f4ef] p-8 ring-1 ring-black/5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{t("contact.name")}</Label>
                <Input id="name" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t("contact.email")}</Label>
                <Input id="email" type="email" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="subject">{t("contact.subject")}</Label>
              <Input id="subject" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="message">{t("contact.message")}</Label>
              <Textarea id="message" rows={6} required />
            </div>
            <Button
              type="submit"
              disabled={sending}
              className="w-full rounded-full bg-[#003366] text-white hover:bg-[#002244]"
            >
              {sending ? t("common.loading") : t("contact.send")}
            </Button>
          </form>
        </div>
      </section>
    </PublicShell>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-4">
      <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-full bg-[#003366] text-white">
        {icon}
      </div>
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-[#0b1226]/60">{label}</div>
        <div className="mt-1 text-base font-medium">{value}</div>
      </div>
    </div>
  );
}
