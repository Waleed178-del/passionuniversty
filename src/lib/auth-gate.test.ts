import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { authRedirectSearch, postAuthDestination, safeRedirectPath } from "./auth-redirect";

const ROUTES_DIR = join(__dirname, "..", "routes", "_authenticated");
const layoutSrc = readFileSync(join(ROUTES_DIR, "route.tsx"), "utf8");
const authPageSrc = readFileSync(join(__dirname, "..", "routes", "auth.tsx"), "utf8");

/**
 * Regression coverage for QA items 2 (auth gating lag) and 23 (Back-button
 * after auth redirect). The test environment is node-only (no DOM renderer),
 * so the gating guarantee is asserted structurally against the layout source:
 * every route under _authenticated/ is a child of this layout, so the gate in
 * route.tsx is the single choke point that decides whether protected chrome
 * can render.
 */

describe("authenticated layout gate (structural)", () => {
  it("computes the gate from loading + user, not from user alone", () => {
    expect(layoutSrc).toContain("authGateState(loading, user)");
  });

  it("renders neither the sidebar chrome nor <Outlet /> before auth resolves", () => {
    // The early return must precede the protected JSX so no child route can
    // mount while the session is loading or absent.
    const gateReturn = layoutSrc.indexOf('if (gate !== "authenticated")');
    const outlet = layoutSrc.indexOf("<Outlet />");
    const sidebar = layoutSrc.indexOf("<AppSidebar />");
    expect(gateReturn).toBeGreaterThan(-1);
    expect(outlet).toBeGreaterThan(gateReturn);
    expect(sidebar).toBeGreaterThan(gateReturn);
  });

  it("bounces unauthenticated visitors with replace (no history entry to go Back to)", () => {
    expect(layoutSrc).toContain(
      'navigate({ to: "/auth", search: authRedirectSearch(href), replace: true })',
    );
  });

  it("does not re-fire the bounce once the router is already heading to /auth", () => {
    // During the route transition the layout is still mounted while the
    // location is already /auth?redirect=…; without this guard the effect
    // re-runs, authRedirectSearch rejects the /auth loop, and the second
    // navigate wipes the redirect param.
    expect(layoutSrc).toContain('!href.startsWith("/auth")');
  });

  it("has exactly one gate definition — no child route re-declares the layout route", () => {
    const files = readdirSync(ROUTES_DIR).filter((f) => f.endsWith(".tsx"));
    const gateDeclarations = files.filter((f) =>
      readFileSync(join(ROUTES_DIR, f), "utf8").includes('createFileRoute("/_authenticated")({'),
    );
    expect(gateDeclarations).toEqual(["route.tsx"]);
    // Sanity: the audit covers a non-trivial route set.
    expect(files.length).toBeGreaterThan(30);
  });

  it("no gated route renders its own auth wall that could leak content around the layout gate", () => {
    // Child routes must rely on the layout gate; a child that returns early
    // on `!user` AFTER rendering partial data would be a leak vector. Child
    // routes legitimately *read* user from useAuth for data fetching, so the
    // assertion is: no child short-circuits rendering on auth at all.
    const files = readdirSync(ROUTES_DIR).filter((f) => f.endsWith(".tsx") && f !== "route.tsx");
    for (const f of files) {
      const src = readFileSync(join(ROUTES_DIR, f), "utf8");
      expect(src, `${f} must not gate rendering on auth itself`).not.toMatch(
        /if\s*\(\s*!user\s*\)\s*return/,
      );
      expect(src, `${f} must not navigate to /auth itself`).not.toContain('to: "/auth"');
    }
  });
});

describe("sign-in return navigation (structural)", () => {
  it("post-auth navigations replace history so Back never returns to sign-in", () => {
    // Navigations that leave the auth page after a successful sign-in use the
    // computed `destination`; those must replace. (Mode switches like
    // "create account" → /apply are user-initiated pushes and may keep
    // history — Back to the sign-in form is correct there.)
    const postAuth = authPageSrc.match(/navigate\(\{[^}]*destination[^}]*\}\)/g) ?? [];
    expect(postAuth.length).toBeGreaterThan(0);
    for (const nav of postAuth) {
      expect(nav, `post-auth navigation must replace: ${nav}`).toContain("replace: true");
    }
  });

  it("auth page lands on postAuthDestination (stored redirect wins)", () => {
    expect(authPageSrc).toContain("postAuthDestination");
    expect(authPageSrc).toContain("safeRedirectPath(search.redirect)");
  });
});

describe("redirect → sign-in → Back round trip", () => {
  it("a deep-linked gated page survives the full sequence", () => {
    // 1. Visitor hits a gated URL cold.
    const intended = "/requests?new=document";
    // 2. Layout bounces to /auth carrying the destination.
    const carried = authRedirectSearch(intended);
    expect(carried).toEqual({ redirect: intended });
    // 3. Auth page validates the stored destination.
    const safe = safeRedirectPath(carried.redirect);
    expect(safe).toBe(intended);
    // 4. Post-auth destination is the original URL — and the auth page uses
    //    replace: true (asserted above), so Back from /requests goes to
    //    whatever preceded the gated page, never to /auth.
    expect(postAuthDestination(safe, false)).toBe(intended);
    expect(postAuthDestination(safe, true)).toBe(intended);
  });

  it("falls back cleanly when no destination was stored", () => {
    expect(postAuthDestination(safeRedirectPath(undefined), false)).toBe("/dashboard");
    expect(postAuthDestination(safeRedirectPath(undefined), true)).toBe("/admissions");
  });

  it("a tampered redirect param degrades to the default, never off-site", () => {
    const tampered = safeRedirectPath("https://evil.example/clone");
    expect(tampered).toBeNull();
    expect(postAuthDestination(tampered, false)).toBe("/dashboard");
  });
});
