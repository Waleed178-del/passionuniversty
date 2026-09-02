/**
 * The application form body, shared by the public intake form, the staff
 * "new application" dialog and the CRM edit dialog. One field set means the
 * three surfaces can never drift apart.
 */
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocaleName } from "@/lib/sis";

export type ApplicationDraft = {
  applicantFullName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantNationalId: string;
  programId: string;
  termId: string;
  gender: "male" | "female" | "other" | "undisclosed";
  nationality: string;
  physicalAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  previousInstitution: string;
  highSchoolGpa: string;
  notes: string;
};

export const emptyDraft: ApplicationDraft = {
  applicantFullName: "",
  applicantEmail: "",
  applicantPhone: "",
  applicantNationalId: "",
  programId: "",
  termId: "",
  gender: "undisclosed",
  nationality: "",
  physicalAddress: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  emergencyContactRelation: "",
  previousInstitution: "",
  highSchoolGpa: "",
  notes: "",
};

/** Trims the draft into the payload the server schema expects. */
export function draftPayload(draft: ApplicationDraft) {
  const text = (v: string) => {
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : null;
  };
  return {
    applicantFullName: draft.applicantFullName.trim(),
    applicantEmail: draft.applicantEmail.trim(),
    applicantPhone: draft.applicantPhone.trim(),
    applicantNationalId: text(draft.applicantNationalId),
    programId: draft.programId || null,
    termId: draft.termId || null,
    gender: draft.gender,
    nationality: text(draft.nationality),
    physicalAddress: text(draft.physicalAddress),
    emergencyContactName: text(draft.emergencyContactName),
    emergencyContactPhone: text(draft.emergencyContactPhone),
    emergencyContactRelation: text(draft.emergencyContactRelation),
    previousInstitution: text(draft.previousInstitution),
    highSchoolGpa: draft.highSchoolGpa.trim() === "" ? null : Number(draft.highSchoolGpa),
    notes: text(draft.notes),
  };
}

/** Minimal client-side guard; the server schema stays the real contract. */
export function draftIsComplete(draft: ApplicationDraft): boolean {
  return (
    draft.applicantFullName.trim().length >= 3 &&
    /.+@.+\..+/.test(draft.applicantEmail.trim()) &&
    draft.applicantPhone.trim().length >= 7
  );
}

type Named = { id: string; name_ar: string; name_en: string };

export function ApplicationFields({
  value,
  onChange,
  programs,
  terms,
}: {
  value: ApplicationDraft;
  onChange: (next: ApplicationDraft) => void;
  programs: Named[];
  terms: Named[];
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const set = (patch: Partial<ApplicationDraft>) => onChange({ ...value, ...patch });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label>{t("crm.fullName")}</Label>
        <Input
          value={value.applicantFullName}
          onChange={(e) => set({ applicantFullName: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.email")}</Label>
        <Input
          type="email"
          value={value.applicantEmail}
          onChange={(e) => set({ applicantEmail: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.phone")}</Label>
        <Input
          value={value.applicantPhone}
          onChange={(e) => set({ applicantPhone: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.nationalId")}</Label>
        <Input
          value={value.applicantNationalId}
          onChange={(e) => set({ applicantNationalId: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.nationality")}</Label>
        <Input value={value.nationality} onChange={(e) => set({ nationality: e.target.value })} />
      </div>
      <div>
        <Label>{t("crm.program")}</Label>
        <Select value={value.programId} onValueChange={(v) => set({ programId: v })}>
          <SelectTrigger>
            <SelectValue placeholder={t("crm.selectProgram")} />
          </SelectTrigger>
          <SelectContent>
            {programs.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {pick({ name_en: p.name_en, name_ar: p.name_ar })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>{t("crm.term")}</Label>
        <Select value={value.termId} onValueChange={(v) => set({ termId: v })}>
          <SelectTrigger>
            <SelectValue placeholder={t("crm.selectTerm")} />
          </SelectTrigger>
          <SelectContent>
            {terms.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {pick({ name_en: s.name_en, name_ar: s.name_ar })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>{t("crm.gender")}</Label>
        <Select
          value={value.gender}
          onValueChange={(v) => set({ gender: v as ApplicationDraft["gender"] })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["male", "female", "other", "undisclosed"] as const).map((g) => (
              <SelectItem key={g} value={g}>
                {t(`crm.gender_${g}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>{t("crm.gpa")}</Label>
        <Input
          inputMode="decimal"
          value={value.highSchoolGpa}
          onChange={(e) => set({ highSchoolGpa: e.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <Label>{t("crm.previousInstitution")}</Label>
        <Input
          value={value.previousInstitution}
          onChange={(e) => set({ previousInstitution: e.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <Label>{t("crm.address")}</Label>
        <Textarea
          rows={2}
          value={value.physicalAddress}
          onChange={(e) => set({ physicalAddress: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.emergencyName")}</Label>
        <Input
          value={value.emergencyContactName}
          onChange={(e) => set({ emergencyContactName: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.emergencyPhone")}</Label>
        <Input
          value={value.emergencyContactPhone}
          onChange={(e) => set({ emergencyContactPhone: e.target.value })}
        />
      </div>
      <div>
        <Label>{t("crm.emergencyRelation")}</Label>
        <Input
          value={value.emergencyContactRelation}
          onChange={(e) => set({ emergencyContactRelation: e.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <Label>{t("crm.notes")}</Label>
        <Textarea rows={3} value={value.notes} onChange={(e) => set({ notes: e.target.value })} />
      </div>
    </div>
  );
}
