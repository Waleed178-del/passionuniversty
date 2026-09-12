# Fix: Homepage shows "8 faculties" instead of 7

## Problem

`src/components/public/home/MetricsStrip.tsx` counts **all** rows in the
`faculties` table for the "Colleges" metric. The table still contains the
retired Tourism & Hospitality college (`THM`, 0 programs), so the metric
shows 8 while every other public surface (faculty grid, filters, profiles)
lists only the 7 official FA25 colleges.

Programmes count is already correct (40 rows; THM has 0 programs).

## Fix (single file, no schema change)

In `MetricsStrip.tsx`, restrict the faculties count to the 7 official
college codes using the existing `FACULTY_CODE_TO_SLUG` mapping from
`src/lib/program-filters.ts`:

```ts
const PUBLIC_FACULTY_CODES = Object.keys(FACULTY_CODE_TO_SLUG); // 7 codes
supabase.from("faculties").select("id", { count: "exact", head: true })
  .in("code", PUBLIC_FACULTY_CODES)
```

This keeps the retired THM row in the database (preserving any historical
references) while making the public metric match the FA25 source of truth.

## Out of scope

- Deleting the `THM` faculty row — left in place deliberately; can be a
  follow-up once we confirm nothing references it.

## Verification

- `tsgo` typecheck passes.
- Build passes (`build OK` in build log).
- Playwright: load `/` in English and Arabic; confirm the colleges metric
  counts up to 7 (and programmes still shows 40+), no console errors.
