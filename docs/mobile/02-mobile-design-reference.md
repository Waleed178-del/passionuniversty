# PIU Platform — Design & Art Direction Reference for the Mobile App

This documents the visual decisions actually made in the web product (source of
truth: `src/styles.css`, `src/routes/__root.tsx`, the public shell and app shell
components) and translates each one into a mobile equivalent. Follow it so the app
reads as the same institution, not a lookalike.

---

## 1. Design intent

**Institutional, not startup.** The product deliberately avoids generic landing-page
tropes: no purple/indigo gradients on white, no default Inter/Poppins, no glassmorphism,
no decorative stock photography where a real asset exists. The register is a
government-adjacent university: deep royal blue authority, restrained gold ceremony,
generous whitespace, dense but calm data tables.

Two visual worlds coexist and must stay distinct in the app too:

| World | Where | Character |
| --- | --- | --- |
| **Public / marketing** | home, programs, admissions info, news, contact | navy + gold + cream, ceremonial, image-led, wide hero rhythm |
| **Authenticated app** | dashboards, tables, forms | light neutral surfaces, royal-blue primary, red accents, information-dense, minimal ornament |

---

## 2. Colour

All colours are semantic tokens in OKLCH. Never hardcode hex in screens — mirror the
token names in the mobile theme so dark mode and future retuning are one edit.

### 2.1 Brand identity

| Token | Light value | Hex intent | Meaning |
| --- | --- | --- | --- |
| `brand` | `oklch(0.323 0.103 253.9)` | `#003366` | Deep Royal Blue — the institution |
| `brand-deep` | `oklch(0.251 0.075 251.9)` | `#002244` | pressed/darker brand |
| `destructive` / academic red | `oklch(0.55 0.22 27)` | `#CC0000` | Bright Academic Red — alerts, seals, emphasis |
| `navy` | `oklch(0.188 0.042 267.7)` | `#0b1226` | public-site background |
| `navy-deep` | `oklch(0.162 0.033 265.6)` | `#070d1c` | public footer / deepest panel |
| `navy-panel` | `oklch(0.226 0.056 267.1)` | `#101a36` | raised panel on navy |
| `gold` | `oklch(0.743 0.117 89.5)` | `#c9a84c` | ceremonial accent, dividers, crest |
| `gold-bright` | `oklch(0.793 0.112 89.3)` | `#d8b862` | hover/active gold |
| `cream` | `oklch(0.967 0.007 88.6)` | `#f6f4ef` | warm text/surface on navy |

### 2.2 App semantic surfaces (light)

```
background   oklch(0.99 0.003 240)     foreground        oklch(0.2 0.03 260)
card         oklch(1 0 0)              card-foreground   oklch(0.2 0.03 260)
primary      oklch(0.32 0.11 258)      primary-foreground oklch(0.99 0 0)
secondary    oklch(0.96 0.01 240)      muted-foreground  oklch(0.45 0.02 260)
accent       oklch(0.94 0.02 25)       accent-foreground oklch(0.35 0.16 25)
destructive  oklch(0.55 0.22 27)       border/input      oklch(0.9 0.008 250)
ring         oklch(0.32 0.11 258)
```

Sidebar (app navigation) is **inverted**: royal-blue surface, white text, red active
indicator — carry this into the mobile drawer/tab bar so navigation always reads as
brand-coloured chrome against light content.

### 2.3 Dark mode (tuned for contrast, not inverted)

Two decisions worth preserving verbatim:

- `accent` in dark mode is a **neutral navy** (`oklch(0.27 0.03 260)`), not the red
  tint — the red hover clashed on calendar and list surfaces. Only `destructive`
  stays red.
- `destructive-foreground` in dark mode is **dark**, not white: white-on-red measured
  3.9:1 (AA fail); dark-on-red is ~5.6:1.

Base dark surfaces: `background oklch(0.15 0.02 260)`, `card oklch(0.2 0.03 260)`,
`primary oklch(0.65 0.15 250)`, borders as `white / 12–15%`.

### 2.4 Data visualisation palette

Ordered, from the identity guide — use in this order, do not substitute:

`#003399` → `#0066CC` → `#3399FF` → `#FF6600` → `#FF3333` → `#CC0000`

Blues for volumes/trends, oranges/reds for exceptions (overdue fees, absences,
integrity violations). Never encode meaning by hue alone: pair with icon or label
for colour-blind users.

---

## 3. Typography

- **Cairo** — Arabic *and* Latin display/headings; the primary voice. Chosen because
  it carries Arabic and Latin in one family, so bilingual pages do not shift texture.
- **Roboto** — Latin body fallback.
- Stack: `"Cairo", "Roboto", system-ui, sans-serif`.

Bundle both fonts in the app (`expo-font` / `pubspec` assets) rather than relying on
system fonts; a system-font fallback visibly breaks the brand in Arabic.

Scale used on the web, and its mobile mapping:

| Role | Web | Mobile (pt/sp) | Weight |
| --- | --- | --- | --- |
| Display / hero | 48–64px | 32–36 | 700 |
| Page title | 30–36px | 24 | 700 |
| Section heading | 20–24px | 18–20 | 600 |
| Body | 16px | 16 | 400 |
| Secondary / meta | 14px | 14 | 400, `muted-foreground` |
| Caption / table meta | 12–13px | 12 | 500, often uppercase + tracking |

Arabic needs more line height than Latin: use `1.7` for Arabic body, `1.5` for Latin.
Never letter-space Arabic text.

**Numerals:** statistics and counters render in Arabic-Indic digits (٠١٢٣…) when the
locale is Arabic. Use a locale-aware number formatter everywhere, including chart axes
and badge counts.

---

## 4. Arabic-first and RTL

Arabic is the **default** locale; English is the alternate. This is a directionality
decision, not a translation afterthought.

- The web resolves locale server-side and sets `<html lang dir>` before paint
  specifically to avoid an RTL flash — the mobile equivalent is to resolve the stored
  locale *before* the first frame (splash screen), never after mount.
- Use logical layout properties only: `start`/`end`, never `left`/`right`
  (`marginStart`, `paddingEnd`, `textAlign: 'start'`). The web sidebar bugs were all
  caused by physical properties; do not repeat them.
- Mirror: chevrons, back arrows, progress direction, drawer side, swipe-to-action
  direction, carousel order.
- Do **not** mirror: the crest/logo, media playback controls, charts with a time axis,
  phone numbers, Latin-script identifiers, code.
- Mixed-direction strings (Arabic sentence containing a Latin course code) need
  bidi isolation — wrap the Latin token rather than letting the paragraph reorder.

---

## 5. Shape, elevation, spacing

- **Radius:** base `0.625rem` (10px) with a full scale `sm 6 / md 8 / lg 10 / xl 14 /
  2xl 18 / 3xl 22`. Cards use `lg`–`xl`, chips use full-round, inputs use `md`.
  Nothing in the product is sharp-cornered; nothing is a pill except status chips.
- **Elevation:** flat by default. Depth comes from borders (`border`) and background
  contrast, not shadows. Reserve shadow for genuinely floating layers: modals,
  bottom sheets, the assistant FAB.
- **Spacing:** 4pt grid; section rhythm `16 / 24 / 32`. Screen gutter 16pt on phones,
  24pt on tablets. Public/marketing screens get roughly double the vertical rhythm of
  app screens — the contrast between "ceremonial" and "operational" is intentional.
- **Touch targets:** minimum 44×44pt. The web's icon-button clipping bug on mobile
  came from undersized hit areas; enforce the minimum in a shared component.

---

## 6. Imagery and ornament

- **Crest/logo:** circular PIUSAD mark. Two variants exist and are used deliberately —
  a transparent PNG for headers, sidebars, and dark surfaces, and a
  **white-circle-backed** variant for the hero/splash so the mark never sits directly
  on photography. The white circle must fit the mark exactly, with no padding halo.
- **Photography:** real campus/faculty imagery only (`hero-building`, `graduation`,
  `campus-life`, `community`, `leadership`, `research`, `business`). Treat with a
  navy overlay (~55–70%) before placing text, so contrast never depends on the photo.
- **Geometric brand patterns** (`pattern-campus`, `pattern-community`,
  `pattern-leadership`, `pattern-research`) replaced placeholder stock art. Use them
  as low-opacity section backgrounds and empty-state art — never as content.
- **Gold hairlines** (1px, `gold` at 40–60%) separate ceremonial sections. This is the
  only decorative flourish the product allows; use it sparingly or it stops meaning
  anything.

---

## 7. Component conventions to carry over

| Web pattern | Mobile equivalent |
| --- | --- |
| Sidebar (blue, red active) | bottom tab bar or drawer in `sidebar` colours, red active indicator |
| App header with breadcrumbs, search, bell, language, theme, account | compact nav bar: title + search icon + bell (badge) + avatar; language & theme move into Settings |
| Data tables | card lists on phone, table on tablet; primary field bold, meta in `muted-foreground`, status chip trailing |
| `DataState` (loading / empty / error) | one shared component: skeletons (never spinners) for loading, pattern-art + one-line guidance + single action for empty, error code → friendly sentence + Retry |
| Status chips | filled tint on `secondary`/`accent`; semantic colours: submitted=blue, pending=amber, approved=green, rejected/overdue=`destructive`, released=brand |
| Stage timeline (requests, admissions) | vertical stepper, RTL-mirrored, current stage in brand, completed in muted, blocked in red |
| Toasts (sonner) | bottom snackbars, one line, action verb; errors persist until dismissed |
| Assistant FAB (gold, signed-in only) | gold circular FAB above the tab bar; hidden for guests/pending accounts; opens a full-height sheet, not a new screen |
| PDF preview dialog | native PDF sheet with Share/Save; ID card and transcript screens are screenshot-blocked |
| Forms | one column, label above field, inline validation on blur, Zod codes → localized field errors, primary action pinned to the bottom on phones |

---

## 8. Motion

Restrained and functional. Durations 150–250ms, standard ease-out; springs only for
sheets. Skeletons shimmer subtly rather than pulse hard. No parallax, no confetti, no
scroll-jacking. Respect *Reduce Motion*: drop to cross-fades.

---

## 9. Accessibility (non-negotiable, already enforced on web)

- Contrast ≥ 4.5:1 body, ≥ 3:1 large text and UI boundaries — verified in both themes.
  The dark-mode `destructive-foreground` decision above exists for exactly this reason.
- Every icon-only control gets an accessibility label in both languages.
- Support Dynamic Type / font scaling up to 200% — no fixed-height text containers.
- Focus/selection uses `ring` (brand blue); never remove focus indication for
  keyboard/switch-control users.
- Images carry alt text; the platform rejects media assets without it
  (`MEDIA_ASSET_MISSING_ALT`) — mirror that requirement in any upload UI.

---

## 10. Tone and content

Formal, plain, bilingual-parity. Every string ships in Arabic and English with equal
care; the Arabic is primary, not a translation of convenience. Errors explain what to
do next in the user's terms ("Your account is awaiting approval" — not
`forbidden`). Money is always shown with its currency and locale-aware digits.
Dates follow the user's locale; keep Gregorian with Arabic month names in `ar`.

Contact surfaces (footer, contact screen, pending-approval screen) include the
official WhatsApp channel **+963 952 800 014** as the fast human path — keep it
visible in the app for the same reason.

---

## 11. Quick starter theme

```ts
export const piu = {
  color: {
    brand: "#003366", brandDeep: "#002244", red: "#CC0000",
    navy: "#0b1226", navyDeep: "#070d1c", navyPanel: "#101a36",
    gold: "#c9a84c", goldBright: "#d8b862", cream: "#f6f4ef",
    light: { background: "#FCFCFD", card: "#FFFFFF", foreground: "#25272E",
             muted: "#F4F5F7", mutedForeground: "#6B7280", border: "#E3E6EB" },
    dark:  { background: "#161821", card: "#22242E", foreground: "#F3F4F6",
             muted: "#2A2C36", mutedForeground: "#A6AAB4", border: "#FFFFFF1F" },
    chart: ["#003399", "#0066CC", "#3399FF", "#FF6600", "#FF3333", "#CC0000"],
  },
  radius: { sm: 6, md: 8, lg: 10, xl: 14, xxl: 18 },
  space: [0, 4, 8, 12, 16, 24, 32, 48],
  font: { display: "Cairo", body: "Cairo", latin: "Roboto" },
} as const;
```

(The hex values are sRGB approximations of the OKLCH tokens — if your platform
supports OKLCH/Display-P3, use the values in §2 directly.)

Integration contract for these screens: see
[`01-mobile-backend-integration.md`](./01-mobile-backend-integration.md).
