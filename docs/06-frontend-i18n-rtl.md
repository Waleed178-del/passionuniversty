# 06 — Frontend, i18n and RTL

## 6.1 Routing

File-based under `src/routes`. `src/routeTree.gen.ts` is generated — never edited.

```text
__root.tsx                      shell: providers, Toaster, auth state listener
index.tsx                       public landing page
about | programs-info | admissions-info | news | faqs | accreditations | contact
auth.tsx | reset-password.tsx   public auth surfaces
_authenticated/route.tsx        integration-managed gate (ssr: false)
_authenticated/*                every signed-in surface
api/public/payments/shamcash.ts external HTTP callback
```

Every route is exactly one of two kinds:

- **Public** — top-level file, SSR on, no auth gate, own `head()` metadata. If an
  action needs sign-in, render an inline "sign in to continue" CTA; never redirect.
- **Authenticated** — under `_authenticated/`, gated once by the managed layout.
  No per-page `beforeLoad` gate, no `useEffect` redirect.

Parent routes (including pathless layouts) must render `<Outlet />`.

## 6.2 Data fetching

Default pattern:

```tsx
const thingsQuery = queryOptions({ queryKey: ["things", page], queryFn: () => listThings({ data: { page } }) });

export const Route = createFileRoute("/_authenticated/things")({
  loader: ({ context }) => context.queryClient.ensureQueryData(thingsQuery),
  component: Things,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});
```

- `useSuspenseQuery` when the loader primed the cache; `useQuery` for secondary or
  user-triggered reads. No `useEffect` fetching.
- Mutations invalidate the narrowest key that can be stale, and use optimistic
  updates where the server outcome is predictable (toggles, roll-call marks).
- Pagination is server-side via `src/hooks/usePagination.ts`, with page state in
  URL search params so pages are linkable and history works.
- Realtime: `src/hooks/useRealtimeRefresh.ts` subscribes to table changes and
  invalidates query keys; `__root.tsx` holds the single
  `supabase.auth.onAuthStateChange` subscriber, filtered to
  `SIGNED_IN` / `SIGNED_OUT` / `USER_UPDATED` — unfiltered it would thrash on
  hourly token refresh, and invalidating on `SIGNED_OUT` would trigger a 401 storm.

## 6.3 Design system

- Tailwind v4 via `src/styles.css`: semantic tokens in `@theme` (colours,
  gradients, shadows, radii). Components use tokens, never `text-white`,
  `bg-black`, or `bg-[#hex]` — those bypass theming and dark mode.
- shadcn primitives live in `src/components/ui` (vendored; exempt from some lint
  rules). Feature components live in `src/components/<domain>/`.
- Shared building blocks: `EmptyState`, `ListSkeleton`, `RichText`, `FileUpload`,
  `PdfDownloadButton`, `GlobalSearch` (Cmd/Ctrl-K via `cmdk`).
- Toasts are `sonner` only; `<Toaster />` is mounted once in `__root.tsx`.
  `@/hooks/use-toast` does not exist in this stack.
- Fonts: Cairo (Arabic) and Roboto (Latin), loaded with a `<link>` in the root
  route head — never `@import` of a remote URL in `styles.css`, which Tailwind v4's
  Lightning CSS cannot resolve.

## 6.4 Internationalisation

- i18next with `src/i18n/en.json` and `src/i18n/ar.json`; `config.ts` wires the
  detector. `src/contexts/I18nProvider.tsx` provides it to the tree.
- Keys are namespaced by domain (`fees.*`, `pay.*`, `support.*`, `common.*`).
  Both files must be updated together; a missing Arabic key is a visible defect.
- Locale is resolved during SSR via `src/lib/locale.functions.ts` and injected in
  `__root.tsx`, so the first painted document already carries the right `lang` and
  `dir` — no flash of the wrong language.
- Domain data is bilingual at the column level (`*_ar`, `*_en`) with per-field
  fallback when one language is absent.
- Dates and numbers use `date-fns` and locale-aware formatting; money formatting
  goes through the shared `useMoney` helper so currency placement is consistent.

## 6.5 RTL correctness

Arabic is a first-class layout, not a mirrored afterthought.

- **Logical properties only.** `ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`/
  `text-start`/`text-end`. Physical utilities (`ml-`, `pr-`, `left-`, `text-left`)
  do not mirror and are blocked by an ESLint rule over `src/**` (with
  `src/components/ui` exempt as vendored code).
- **Directional icons mirror explicitly** via `src/hooks/useDirection.ts`:
  chevrons, arrows, and "next/previous" affordances swap in RTL. Icons with
  intrinsic meaning (clock, download) do not.
- Charts, tables and grids are checked in both directions; horizontal scroll and
  sticky columns are the usual regressions.
- Vertical rhythm uses logical spacing so stacking is direction-agnostic.

## 6.6 Accessibility

- Semantic HTML with a single `<h1>` per page; landmarks around nav/main/footer.
- All interactive elements reachable by keyboard; dialogs trap focus (Radix).
- Media alt text is enforced at the database level for CMS content (bilingual).
- Colour is never the only signal: statuses pair a badge colour with a text label.
- Skeletons and empty states carry accessible text, not just shapes.

## 6.7 SEO for public routes

Each public route defines its own `head()` with a unique title (< 60 chars),
description (< 160 chars), `og:title`, `og:description`, `og:type` and
`twitter:card`. Where a route renders a real hero image from an absolute HTTPS
URL, that exact URL is set as `og:image` / `twitter:image` in the leaf `head()`
— never on `__root`, and never a relative or placeholder URL.

## 6.8 Frontend pitfalls specific to this stack

- No `react-router-dom`, `BrowserRouter`, `src/pages`, or an `App.tsx` page switcher.
- `react-helmet-async` is not used; metadata is the route `head()` option.
- `<ClientOnly>` gates *rendering*, not imports — a browser-only library must also
  be dynamically imported (`React.lazy` / `await import` in `useEffect`).
- Never name an SSR-reachable module `*.client.*`; the SSR build rejects the
  pattern even behind a dynamic import.
- Literal braces in JSX text must be escaped (`{"{"}`), and no module-scope
  randomness (see [01 §1.6](./01-architecture.md)).
