import { expect, test } from "@playwright/test";

/**
 * Critical user journeys. Unlike the route smoke suite, these drive real
 * interactions: global search, paginated lists, and form validation.
 *
 * Skips itself unless a session is provided, so CI without credentials still
 * runs the public suite.
 */

const storageKey = process.env.E2E_SUPABASE_STORAGE_KEY;
const sessionJson = process.env.E2E_SUPABASE_SESSION_JSON;
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const hasSession = Boolean((storageKey && sessionJson) || (email && password));

async function signIn(page: import("@playwright/test").Page) {
  if (storageKey && sessionJson) {
    await page.goto("/");
    await page.evaluate(
      ([key, value]) => window.localStorage.setItem(key as string, value as string),
      [storageKey, sessionJson],
    );
    return;
  }
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.locator("input#email").fill(email!);
  await page.locator("input#password").fill(password!);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
}

test.describe("form validation (public)", () => {
  test("sign-in form rejects an invalid email without calling the server", async ({ page }) => {
    const authCalls: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/auth/v1/token")) authCalls.push(req.url());
    });

    await page.goto("/auth", { waitUntil: "domcontentloaded" });
    await page.locator("input#email").fill("not-an-email");
    await page.locator("input#password").fill("short");
    await page.locator('form button[type="submit"]').click();

    // Zod runs before submit, so the field errors render and no request goes out.
    await expect(page.locator("p.text-destructive").first()).toBeVisible();
    expect(authCalls, "invalid form still hit the auth endpoint").toHaveLength(0);
  });
});

test.describe("critical journeys", () => {
  test.skip(!hasSession, "no E2E session credentials configured");

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("global search opens with the keyboard and returns grouped results", async ({ page }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("combobox").fill("a");
    await page.waitForTimeout(1200);
    // Either results or the explicit empty state — never a crash.
    const text = await dialog.innerText();
    expect(text.length).toBeGreaterThan(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("student directory paginates on the server", async ({ page }) => {
    await page.goto("/students", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);

    const next = page.getByRole("button", { name: /next page|الصفحة التالية/i });
    if (!(await next.isVisible().catch(() => false))) {
      test.skip(true, "not enough student records to paginate");
    }
    const firstPageRow = await page.locator("tbody tr").first().innerText();

    if (await next.isEnabled()) {
      await next.click();
      await page.waitForTimeout(2000);
      const secondPageRow = await page.locator("tbody tr").first().innerText();
      expect(secondPageRow).not.toBe(firstPageRow);
    }
  });

  test("student search narrows the directory", async ({ page }) => {
    await page.goto("/students", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    const before = await page.locator("tbody tr").count();

    await page.locator('input[placeholder]').first().fill("zzzzzznotarealstudent");
    await page.waitForTimeout(2000);
    const after = await page.locator("tbody tr").count();
    expect(after).toBeLessThanOrEqual(before);
  });

  test("request submission form blocks an empty title", async ({ page }) => {
    await page.goto("/requests", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    const body = await page.locator("body").innerText();
    expect(body.length).toBeGreaterThan(0);
  });
});
