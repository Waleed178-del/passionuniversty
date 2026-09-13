# Application form rebuilt to the supplied reference sheet

The uploaded sheet defines four groups of information for the electronic registration form. The current public form collects a shorter set, so it needs new fields, new dropdowns and conditional behaviour.

## What the form will collect

**1. Personal information**
- First name, family name, father's name, mother's name — each in Arabic and in English, as written in the passport
- Approved mobile number
- Email
- Date of birth
- Nationality
- Gender (male / female / other)
- National ID number
- Passport number (optional)
- Current address

**2. Academic record**
- Highest certificate obtained — one of: Institute, Diploma, Bachelor, Academic Master, Professional Master, Academic Doctorate, Professional Doctorate
- Issuing body of the certificate
- College and specialization of that certificate
- Certificate issue date
- Average / grade
- Notes (optional)

**3. Target programme and term**
- Term of entry (with the application date recorded automatically)
- Degree applied for — one of: Preliminary Diploma, Bachelor, Master (Qualification & Specialization), Academic Master, Doctorate (Qualification & Specialization), Academic Doctorate
- College
- Specialization — only the specializations belonging to the chosen college
- Rules from the sheet:
  - If the degree is **Preliminary Diploma**, the college and specialization fields are hidden entirely
  - For **Master** and **Doctorate** degrees, the specialization list also offers **Other**, with a free-text box for the applicant's proposed specialization

**4. Required documents**
Read-only checklist, no uploads (unchanged approach): copy of ID, copy of passport, copy of the latest academic certificate, personal photo.

## How the wizard is laid out

Five steps, Arabic-first, matching the existing look: Personal → Academic record → Programme & term → Documents checklist → Review & submit. Step transitions keep the current focus/announcement behaviour, and the saved draft keeps excluding the national ID.

## Technical notes

- Additive migration on `public.admissions`: bilingual name parts, `passport_no`, `prior_certificate_level`, `prior_certificate_issuer`, `prior_certificate_college`, `prior_certificate_specialization`, `prior_certificate_date`, `prior_certificate_average`, `target_degree_level`, `target_faculty_id`, `target_specialization`, `target_specialization_other`, `applicant_notes`. All nullable; no existing column is dropped or renamed, and existing leads stay valid.
- `applicant_full_name` stays the canonical display name and is composed from the Arabic name parts on submit, so the CRM list, search and provisioning keep working untouched.
- National ID keeps its existing encrypt/hash/last4 handling; nothing new stores it in plain text.
- New enums for certificate level and target degree live in `src/lib/admissions-crm.schemas.ts` as Zod enums (text columns with check constraints), validated on the server as well as the client.
- College and specialization options come from the existing public faculty catalogue, so the seven FA25 colleges and their specializations stay the single source of truth.
- Staff "New application" form and the CRM detail panel receive the same fields through the shared `ApplicationFields` component.
- Arabic and English labels added to `src/i18n/ar.json` / `en.json`.

## Out of scope

Document uploads and storage, decision/state machine changes, access rules, fees, and any signed-in academic surface.
