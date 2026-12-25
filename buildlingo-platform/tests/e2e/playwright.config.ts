import { defineConfig } from "@playwright/test";

/** Runs against an already running local stack with demo data (`manage.py seed_demo`). */
export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  reporter: "list",
  outputDir: process.env.E2E_OUTPUT ?? "./test-results",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:5180",
    // Uses the installed Chrome by default; set E2E_CHANNEL=chromium for Playwright's own build.
    channel: process.env.E2E_CHANNEL ?? "chrome",
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
  },
});
