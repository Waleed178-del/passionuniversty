# Global UI/UX pass: WhatsApp button, contact CTA, menu fix, AI helper polish

## 1. Floating WhatsApp button (new)

A round WhatsApp button pinned to the bottom corner of every public page — bottom-left in Arabic, bottom-right in English — that opens a direct chat with +963 952 800 014 in a new tab.

- Stacks in the opposite corner from the existing AI helper button, so the two never overlap; both lift above the "Apply now" bar when it appears.
- Gentle pulse at rest, slight lift on hover, screen-reader label ("Chat on WhatsApp" / "تواصل عبر واتساب").
- The number lives in one place so it can be changed once and apply everywhere.

## 2. Contact band above the footer (new)

A short "Contact us / تواصل معنا" band added once in the shared page frame, so it shows on every public page just above the footer:

- Phone (+963 952 800 014), email (info@piu-syr.education) and WhatsApp, each tappable.
- A button through to the existing contact page.
- Uses current brand colours, typography, light/dark and RTL rules; no new content invented.

## 3. Menu dropdown stability fix

The header menus currently close the moment the cursor leaves the menu title, which makes items hard to reach.

- Rebuild the header dropdowns on the app's existing Radix dropdown component.
- Clicking a menu title locks it open; hovering opens it but no longer closes it while moving toward the items.
- No dead gap between the title and the panel.
- Closes on outside click, Escape, or choosing a destination. Keyboard arrow-key navigation comes for free.
- Mobile menu behaviour is unchanged.

## 4. AI knowledge-base helper

Stays limited to signed-in, approved accounts (your choice). Work here is polish on what already exists:

- Verify answers stay grounded on the stored platform documents and that the helper says it doesn't know rather than guessing.
- Clear states for loading, streaming answer text, and failures (including "too many requests" and "out of credits"), with a retry that keeps the typed question.
- Helper window and its button re-checked at small screen widths and in Arabic.

## Technical notes

- New `src/components/public/WhatsAppFab.tsx`; number/URL added to `src/lib/public-links.ts` (`wa.me/963952800014`) and reused by the footer icon.
- New `src/components/public/ContactBand.tsx`, rendered in `PublicShell` between `<main>` and `PublicFooter`; `/contact` route already exists.
- `NavDropdown` in `src/components/public/PublicShell.tsx` replaced with `DropdownMenu` (`src/components/ui/dropdown-menu.tsx`), `modal={false}`, `sideOffset={0}`, hover-open + click-lock via controlled `open` state; removes the current `onMouseLeave` close.
- FAB z-index/offsets coordinated with `AssistantLauncher` and the `data-sticky-bar` attribute set by `StickyApplyBar`.
- Assistant path reviewed only: `src/components/rag/AssistantChat.tsx`, `src/lib/rag-engine.server.ts`, `src/routes/api/rag.$.ts` — no change to the role allow-list, no schema or access-rule changes.
- New Arabic/English strings added to the existing translation files.
- Verified with typecheck, build, and a browser pass at 375px and desktop in both languages.
