import { chromium, type FullConfig } from "@playwright/test";

/**
 * Warms the dev server before any spec runs. On a cold CI runner Vite
 * discovers and pre-bundles dependencies on the first real browser visit and
 * then force-reloads the page, which detaches elements mid-test and made the
 * first specs flaky. Visiting the key routes once absorbs that reload here.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:8080";
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const path of ["/", "/auth", "/dashboard", "/about", "/news"]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.goto(`${baseURL}${path}`, { waitUntil: "networkidle", timeout: 120_000 }).catch(() => {});
    }
  }
  await browser.close();
}
