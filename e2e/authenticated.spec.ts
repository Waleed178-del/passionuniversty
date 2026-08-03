import { expect, test } from "@playwright/test";

/**
 * Authenticated smoke suite. Skips itself unless a session is provided, so the
 * public suite still runs in environments without credentials.
 *
 * Provide either:
 *   E2E_SUPABASE_STORAGE_KEY + E2E_SUPABASE_SESSION_JSON  (preferred), or
 *   E2E_EMAIL + E2E_PASSWORD                              (form sign-in)
 */

const storageKey = process.env.E2E_SUPABASE_STORAGE_KEY;
const sessionJson = process.env.E2E_SUPABASE_SESSION_JSON;
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const hasSession = Boolean((storageKey && sessionJson) || (email && password));

test.describe("authenticated routes", () => {
  test.skip(!hasSession, "no E2E session credentials configured");

  test.beforeEach(async ({ page }) => {
    if (storageKey && sessionJson) {
      await page.goto("/");
      await page.evaluate(
        ([key, value]) => window.localStorage.setItem(key as string, value as string),
        [storageKey, sessionJson],
      );
    } else {
      await page.goto("/auth", { waitUntil: "domcontentloaded" });
      await page.locator("input#email").fill(email!);
      await page.locator("input#password").fill(password!);
      await page.locator('form button[type="submit"]').click();
      await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
    }
  });

  const routes = [
    "/dashboard",
    "/admissions",
    "/students",
    "/programs",
    "/faculties",
    "/courses",
    "/enrollments",
    "/learning",
    "/assignments",
    "/exams",
    "/grading",
    "/gradebook",
    "/proctoring",
    "/attendance",
    "/curriculum",
    "/timetable",
    "/calendar",
    "/fees",
    "/requests",
    "/documents",
    "/cms",
    "/notifications",
    "/messaging",
    "/assistant",
    "/analytics",
    "/reports",
    "/administration",
    "/settings",
  ];

  for (const path of routes) {
    test(`${path} loads for a signed-in user`, async ({ page }) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2500);

      // Never silently redirected back to sign-in.
      expect(page.url(), `${path} redirected to /auth`).not.toContain("/auth");

      const body = page.locator("body");
      await expect(body, `${path} hit its error boundary`).not.toContainText(
        "Something went wrong",
      );
      await expect(body, `${path} reported a permission failure`).not.toContainText(
        "You do not have permission",
      );
      const text = (await body.innerText()).trim();
      expect(text.length, `${path} rendered an empty body`).toBeGreaterThan(0);
    });
  }
})
  // The sign-in form itself is part of the contract: CI runs this with
  // E2E_EMAIL/E2E_PASSWORD so a broken auth screen fails the pipeline even when
  // a pre-minted session would have skipped past it.
  test("email sign-in reaches the dashboard", async ({ page }) => {
    test.skip(!email || !password, "no form credentials configured");
    await page.context().clearCookies();
    await page.goto("/auth", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("input#email").fill(email!);
    await page.locator("input#password").fill(password!);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.locator("body")).not.toContainText("Something went wrong");
  });
});
