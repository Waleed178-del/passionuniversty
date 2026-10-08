import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke coverage over the routes that matter most. Assumes the dev server is
 * already running on 8080 (`bun run dev`); run with `bun run test:e2e`.
 *
 * Browsers are not downloaded automatically — run `bunx playwright install
 * chromium` once before the first local run.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  globalSetup: "./e2e/global-setup.ts",
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
