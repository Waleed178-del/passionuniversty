import { expect, test } from "@playwright/test";

/**
 * Public-route smoke suite. No session required, so this half runs anywhere and
 * is the regression net for the marketing/CMS surfaces.
 */

const publicRoutes = [
  "/",
  "/about",
  "/programs-info",
  "/admissions-info",
  "/accreditations",
  "/faqs",
  "/news",
  "/contact",
  "/auth",
  "/reset-password",
];

for (const path of publicRoutes) {
  test(`public route ${path} renders without crashing`, async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), `${path} responded ${response?.status()}`).toBeLessThan(400);

    // The root error boundary and the leaf boundary both render this copy.
    await expect(page.locator("body")).not.toContainText("Something went wrong");
    await expect(page.locator("body")).not.toContainText("Page not found");

    // A blank body means the shell failed to hydrate.
    const text = (await page.locator("body").innerText()).trim();
    expect(text.length, `${path} rendered an empty body`).toBeGreaterThan(0);

    expect(
      consoleErrors.filter((e) => !e.includes("404") && !e.toLowerCase().includes("favicon")),
      `${path} logged console errors`,
    ).toEqual([]);
  });
}

test("sign-in page exposes the recovery flows", async ({ page }) => {
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await expect(page.locator("input#email")).toBeVisible();
  await expect(page.locator("input#password")).toBeVisible();
  await expect(page.locator("form")).toBeVisible();
  // Sign-up toggle, forgot-password and magic-link entry points.
  expect(await page.locator("button").count()).toBeGreaterThanOrEqual(4);
});

test("public logo plates stay circular and aligned on phone and desktop", async ({ page }) => {
  for (const viewport of [
    { width: 393, height: 748 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const plates = page.locator("[data-logo-plate]");
    await expect(plates.first()).toBeVisible();
    expect(await plates.count()).toBeGreaterThanOrEqual(2);

    for (const plate of await plates.all()) {
      const geometry = await plate.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const image = element.querySelector("img")?.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          radius: getComputedStyle(element).borderRadius,
          imageWidth: image?.width ?? 0,
          imageHeight: image?.height ?? 0,
        };
      });
      expect(Math.abs(geometry.width - geometry.height)).toBeLessThanOrEqual(0.5);
      expect(Number.parseFloat(geometry.radius)).toBeGreaterThanOrEqual(geometry.width / 2);
      expect(geometry.imageWidth).toBeGreaterThanOrEqual(geometry.width);
      expect(geometry.imageHeight).toBeGreaterThanOrEqual(geometry.height);
    }
  }
});

test("protected routes bounce anonymous visitors to sign-in", async ({ page }) => {
  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/auth/, { timeout: 15_000 });
  expect(page.url()).toContain("/auth");
});
