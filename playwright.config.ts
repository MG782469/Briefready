import { defineConfig, devices } from "@playwright/test";

/**
 * E2E (plan 14.3): paste -> review -> edit -> reply -> export, on desktop and a phone viewport.
 * The app runs with LLM_PROVIDER=none, so the samples use the offline demo double and any other
 * text runs rules-only: deterministic, no keys, no network. Locally it reuses Microsoft Edge;
 * CI installs Playwright's Chromium.
 */
const PORT = 3311;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", acceptDownloads: true },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: CI ? undefined : "msedge" } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: CI ? undefined : "msedge" } },
  ],
  webServer: {
    command: CI ? `npx next start -p ${PORT}` : `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
    env: { LLM_PROVIDER: "none" },
  },
});
