# PIU Visual Identity Decisions

This record resolves contradictions and omissions in the supplied 15-page visual identity guide.

## Approved decisions

- **Primary blue:** `#003366` is authoritative everywhere. The `#003399` value on the chart page is treated as a drafting error.
- **Chart-only colors:** `#0066CC`, `#3399FF`, `#FF6600`, `#FF3333`, and `#CC0000` are restricted to chart variables. They are not general interface colors.
- **Logo plate:** every visible logo uses a circular white plate with the official safe area. The browser favicon alone remains transparent.
- **Institution name:** names remain frozen in `src/lib/institution.ts`. None of the conflicting forms in the guide are adopted.
- **Public dark mode:** the public marketing and admissions surfaces use the approved light palette only. Signed-in dark mode uses accessible technical tints, not claimed as approved identity colors.
- **Footer:** the guide supplies visual direction only. Links, contacts, and dates continue to come from verified project content.

## Named technical deviations

### Arabic typography

The guide specifies Roboto but names no Arabic family. Cairo is retained for Arabic because it provides complete Arabic shaping, readable UI weights, and stable cross-platform metrics. Arabic body line-height remains at least 1.8 on public content.

### Icons

The existing Lucide outline library is retained rather than recreating the guide's inconsistent icon sets. Icons use a 1.5px rounded outline and blue/red pairing matching the outlined direction on page 10.

## Deferred decisions

- Student-card layout remains unchanged until page 14 or page 15 is formally approved.
- The parent-university ID and QR code shown on page 15 are separate feature requests, not visual styling.
