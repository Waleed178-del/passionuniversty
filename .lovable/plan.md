# Make pages load faster

Goal: the public pages appear almost instantly, and the signed-in pages show their
first useful content sooner. Nothing about how the system works or who can see what
changes — this is purely about the order and size of what the browser downloads.

## The rule we will follow

**Eager (load it now)** — only what the visitor sees in the first screenful:
the top banner picture of the page they opened, the logo, the fonts, the menu,
and the main list or figures that page exists to show.

**Lazy (load it when needed)** — everything else:
pictures further down the page, charts, the PDF maker, the assistant chat panel,
the calendar picker, the rich text editor, dialogs, and any tab the visitor has
not opened yet. Also every page they have not navigated to.

## What we will change

1. **Split the code per page.** Today one large bundle is built for the whole
   portal, so opening the sign-in page also downloads the exams, fees and
   timetable screens. We switch on automatic per-page splitting so each page
   downloads only its own code.

2. **Load heavy tools only on demand.** Charts (analytics, security review),
   the PDF generator, the assistant chat, and the survey/curriculum editors are
   pulled in the moment they are actually opened, not on page load.

3. **Prepare the next page on hover.** When someone hovers or focuses a menu
   link, we quietly fetch that page's code in the background, so the click feels
   instant.

4. **Publish the public pages as ready-made files.** Home, About, Programs,
   Admissions info, Accreditations, News, FAQs, Contact, Privacy and Terms have
   the same content for everyone, so they can be produced once at build time and
   served immediately. Signed-in pages are explicitly excluded — they must stay
   per-visitor.

5. **Fix the pictures.** The images shipped with the site are large photos
   (100–285 KB each, the logo alone 285 KB). We generate modern compressed
   versions at build time, mark the one banner image on each page as the priority
   image, and mark every other image as lazy. Expected saving on the home page:
   roughly 1 MB down to a small fraction of it.

6. **Fetch the page data while the page is still opening.** Right now every
   screen renders, then asks the server for its data, so there is a visible empty
   moment. The main data for a page starts loading as soon as navigation begins,
   and secondary panels (side lists, counters, history) keep loading separately
   so they never hold up the main content.

7. **Keep already-seen data.** Reference lists (terms, programmes, courses,
   faculties) are held longer in memory so moving back and forth between screens
   does not re-fetch the same rows.

## Order of work

1. Per-page splitting + hover preloading (biggest win, lowest risk)
2. Heavy tools on demand (charts, PDF, assistant, editors)
3. Images: compression, priority banner, lazy for the rest
4. Static publishing of the public pages
5. Data fetching starts with navigation, on the highest-traffic screens first
   (dashboard, learning, fees, requests, exams)
6. Longer caching of reference lists

Each step is measured before and after, and I report the actual numbers.

## Technical notes

- `vite.config.ts`: raise `@lovable.dev/vite-tanstack-config` from 2.13.1 to the
  current version (prerender config is inert below 2.20.0), then add
  `tanstackStart.pages` listing the public routes with
  `prerender: { enabled: true, autoStaticPathsDiscovery: false }` so no
  `_authenticated` route is ever prerendered. Add `vite-imagetools` for
  build-time AVIF/WebP variants.
- Enable `autoCodeSplitting` in the TanStack Start plugin options; set
  `defaultPreload: "intent"` in `src/router.tsx` (keep
  `defaultPreloadStaleTime: 0`).
- `recharts` reaches the bundle via `src/components/ui/chart.tsx`,
  `analytics.tsx` and `security-audit.tsx`; wrap those chart bodies in
  `React.lazy` + `Suspense`. `pdf-lib` is already server-side only
  (`*.server.ts`) — verify no client path pulls it after splitting.
- Data loading: add route `loader`s calling
  `context.queryClient.ensureQueryData(...)` for the primary query of each heavy
  route and switch its component to `useSuspenseQuery`; use non-awaited
  `prefetchQuery` for secondary panels. Protected routes already sit under
  `_authenticated`, which is gated before the loader runs, so
  `requireSupabaseAuth` server functions are safe there. Public routes keep
  client-side `useQuery`.
- Per-route `head().links` gets `rel="preload" as="image" fetchpriority="high"`
  for the single LCP image of that route only.
- Query defaults: per-query `staleTime` of 10–30 min for reference lookups
  instead of raising the global 60 s default.
