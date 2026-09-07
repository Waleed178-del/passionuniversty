# Make pages load faster — Revised Plan

**Goal:** Public pages load nearly instantly; signed-in pages show their first useful content within 2 seconds. No changes to functionality or access control — purely about download order and size.

---

## The rule we follow

**Eager (load immediately)** — only the first screenful:

- Banner image and logo
- Fonts
- Navigation menu
- Primary list or figures that justify the page

**Lazy (load on demand)** — everything else:

- Images below the fold
- Heavy components: charts, PDF tools, chat, rich editors, date pickers, dialogs
- Secondary panels: sidebars, counters, history
- Unopened tabs and unvisited pages

---

## Changes to make

### 1. Split code per-page + hover preloading

- Enable TanStack Start's automatic per-page code splitting so each page bundles only its own code
- Preload the next page's code when hovering or focusing a menu link (no extra data fetching yet)
- **Risk:** Protected routes under `_authenticated` may preload but fail auth—preload intent only on public routes or after auth confirmation
- **Measurement:** Reduction in initial bundle size (use `vite-plugin-visualizer`)

### 2. Load heavy tools on demand

- Wrap chart components (`analytics.tsx`, `security-audit.tsx`) in `React.lazy` + `Suspense`
- Verify `pdf-lib` stays server-only (`*.server.ts`); no client path should pull it after splitting
- Move rich text editors, survey/curriculum builders, and assistant chat to `React.lazy`
- Provide a minimal loading state (skeleton or spinner) for all Suspense boundaries
- **Risk:** First interaction with a heavy tool will show a loading delay—users should see instant UI feedback
- **Measurement:** Time to interactive (TTI) for those features

### 3. Optimize images

- Generate AVIF and WebP variants at build time using `vite-imagetools`
- Mark the single hero/LCP image on each page as `fetchpriority="high"` and `loading="eager"`
- Set explicit `width` and `height` on all images to prevent Cumulative Layout Shift (CLS)
- Mark all other images as `loading="lazy"`
- Expected saving: ~1 MB on homepage down to ~100–150 KB
- **Measurement:** LCP (Largest Contentful Paint) and CLS scores

### 4. Publish public pages as static HTML

- Pre-render public pages at build time: Home, About, Programs, Admissions, Accreditations, News, FAQs, Contact, Privacy, Terms
- Serve with aggressive cache headers (`Cache-Control: public, max-age=86400` or higher)
- Signed-in pages remain per-visitor (dynamic)
- Set `autoStaticPathsDiscovery: false` to prevent accidentally prerendering `_authenticated` routes
- **Risk:** Stale content if updates aren't tied to a rebuild—establish a rebuild/cache-clear trigger
- **Measurement:** Time to first byte (TTFB) for public pages (should be <100 ms)

### 5. Fetch primary data while the page opens

- Add route `loader` functions that call `context.queryClient.ensureQueryData(...)` for each page's main query
- Switch components to `useSuspenseQuery` to handle loading via Suspense
- Use non-awaited `prefetchQuery` for secondary panels so they load separately
- Protected routes under `_authenticated` are gated before the loader runs—`requireSupabaseAuth` server functions are safe
- **Error handling:** Loaders should throw (TanStack Start's default error boundary will catch); define a custom error boundary for graceful fallback UI
- **Measurement:** Time between navigation start and first meaningful paint

### 6. Keep already-seen reference data longer

- Set per-query `staleTime` individually for reference lookups:
  - Terms, programs, faculties: 20 min
  - Courses: 15 min
  - User-specific data (requests, grades): 5 min
- Leave global default at 60 s for everything else
- Define a cache eviction strategy: if reference data changes (e.g., new term added), invalidate via `queryClient.invalidateQueries()`
- **Measurement:** Number of duplicate network requests across navigation

---

## Order of work (measured each step)

### Phase 1: Foundations (Week 1)

1. Upgrade `vite.config.ts`: TanStack Start plugin, `vite-imagetools`, image preload headers
2. Enable per-page code splitting + intent-based preloading on public routes only
3. **Baseline metrics:** Bundle sizes, LCP, TTI, TTFB

### Phase 2: Quick wins (Week 2)

4. Wrap heavy tools in `React.lazy` + `Suspense` with skeleton loaders
5. Compress and generate image variants; mark LCP images
6. **Metrics:** Bundle size (chart bundle), LCP, CLS

### Phase 3: Data loading (Week 3)

7. Add route loaders for the highest-traffic pages first: Dashboard, Learning, Fees, Requests, Exams
8. Define error boundaries and stale-time values for reference queries
9. **Metrics:** TTI, first contentful paint (FCP), data fetch waterfall

### Phase 4: Static publishing (Week 4)

10. Pre-render public pages and configure cache headers
11. Validate no `_authenticated` routes are prerendered
12. **Metrics:** TTFB for public pages, overall lighthouse score

### Phase 5: Polish (Week 5)

13. Extend data loading to remaining pages
14. Tune reference query staleTime based on actual usage patterns
15. Add service worker for offline fallback (optional; measure impact first)
16. **Metrics:** Full lighthouse audit, Core Web Vitals, memory usage

---

## Targets to hit


| Metric                    | Target                  | How to measure                              |
| ------------------------- | ----------------------- | ------------------------------------------- |
| **LCP (public)**          | < 1.5 s                 | Chrome DevTools, Lighthouse                 |
| **TTI (signed-in)**       | < 2.5 s                 | Performance tab, `PerformanceObserver`      |
| **CLS**                   | < 0.1                   | Lighthouse                                  |
| **Initial bundle**        | < 200 KB (gzip)         | `vite-plugin-visualizer`                    |
| **Chart bundle**          | Loaded on demand        | Network tab; should not appear on page load |
| **TTFB (public)**         | < 100 ms                | Chrome Network tab                          |
| **Homepage image weight** | < 150 KB (all variants) | Network tab, before/after                   |


---

## Technical implementation details

### Vite config (`vite.config.ts`)

```typescript
import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/start/vite';
import imageTools from 'vite-imagetools';

export default defineConfig({
  plugins: [
    tanstackStart({
      autoCodeSplitting: true,
      defaultPreload: 'intent', // Only for public routes
      pages: [
        { route: '/', prerender: { enabled: true } },
        { route: '/about', prerender: { enabled: true } },
        { route: '/programs', prerender: { enabled: true } },
        { route: '/admissions', prerender: { enabled: true } },
        // ... other public pages
        // NEVER include _authenticated routes here
      ],
    }),
    imageTools(),
  ],
});

```

### Route config (`src/router.tsx`)

```typescript
export const router = createRouter({
  routeTree,
  defaultPreloadStaleTime: 0, // Preload immediately on intent
  defaultPreload: 'intent', // Only on public routes or after auth
});

// Protect intent preloading on auth routes:
createFileRoute('/_authenticated')({
  beforeLoad: async ({ context }) => {
    // Auth check happens here, before any preload
    if (!context.user) throw redirect({ to: '/login' });
  },
});

```

### Chart lazy loading (`src/components/ui/chart.tsx`)

```typescript
const AnalyticsChart = React.lazy(() => 
  import('./AnalyticsChartBody').then(m => ({ default: m.AnalyticsChartBody }))
);

export function Analytics() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <AnalyticsChart />
    </Suspense>
  );
}

```

### Data loading with TanStack Start (`src/routes/_authenticated/dashboard.tsx`)

```typescript
const dashboardQueryOptions = queryOptions({
  queryKey: ['dashboard'],
  queryFn: async () => {
    const { data } = await requireSupabaseAuth(fetchDashboard)();
    return data;
  },
  staleTime: 5 * 60 * 1000, // 5 min
});

export const Route = createFileRoute('/_authenticated/dashboard')({
  loader: async ({ context }) => {
    // Fetch primary data BEFORE rendering the component
    return context.queryClient.ensureQueryData(dashboardQueryOptions);
  },
  component: DashboardPage,
  errorComponent: DashboardErrorBoundary, // Handle loader errors
});

function DashboardPage() {
  const { data } = useSuspenseQuery(dashboardQueryOptions);
  return <div>{/* Render with data */}</div>;
}

```

### Image optimization (`src/components/HeroImage.tsx`)

```typescript
// Import generates AVIF, WebP, and fallback
import heroSrc from '@/assets/hero.jpg?width=1200&format=avif;webp;jpg';

export function HeroImage() {
  return (
    <picture>
      <source srcSet={heroSrc['avif']} type="image/avif" />
      <source srcSet={heroSrc['webp']} type="image/webp" />
      <img
        src={heroSrc['jpg']}
        alt="Hero banner"
        width={1200}
        height={600}
        fetchPriority="high"
        loading="eager"
      />
    </picture>
  );
}

```

### Reference query staleTime strategy

```typescript
// Define stale times per query family
const referenceQueriesConfig = {
  terms: { staleTime: 20 * 60 * 1000 }, // 20 min
  programs: { staleTime: 20 * 60 * 1000 }, // 20 min
  faculties: { staleTime: 20 * 60 * 1000 }, // 20 min
  courses: { staleTime: 15 * 60 * 1000 }, // 15 min
  user_specific: { staleTime: 5 * 60 * 1000 }, // 5 min (grades, requests)
};

// On admin update to reference data:
const onReferenceDataUpdated = (type: 'terms' | 'programs' | 'faculties' | 'courses') => {
  queryClient.invalidateQueries({
    queryKey: [type],
  });
};

```

---

## Critical considerations NOT to miss

### Accessibility

- Suspense loading states must be announced to screen readers (`aria-busy`, `aria-label`)
- Form interactions should not preload on intent (avoid false expectations)
- Keyboard navigation must trigger preload the same as hover

### Error handling

- Route loaders that throw should show a clean error page (implement `errorComponent` on every route with a loader)
- Network failures during preload should fail silently (don't prevent navigation)
- Implement retry logic for critical loaders

### Measurement and monitoring

- Add `PerformanceObserver` to track LCP, FCP, INP in production
- Log slow queries to identify cache tuning opportunities
- Monitor `prefetchQuery` failures to detect incorrect cache invalidation

### Progressive enhancement

- Public pages should render static HTML first (no JS required for content)
- Consider a low-JS fallback for heavy tools (or clear messaging that JS is required)

### Cache invalidation

- Define clear ownership of each cache key
- On data mutations (e.g., creating a new term), explicitly invalidate related queries
- Do NOT rely on global cache invalidation—too heavy

---

## What to avoid

❌ **Don't** preload on intent after the user logs in until auth is confirmed  
❌ **Don't** set staleTime so high that stale data becomes a UX problem (test with 2–3 day old data)  
❌ **Don't** lazy-load critical components (use lazy only for truly optional features)  
❌ **Don't** forget error boundaries on every lazy boundary  
❌ **Don't** set `fetchpriority="high"` on more than one image per page (defeats the purpose)  
❌ **Don't** rely on prerendering for personalized content—it will be stale or broken