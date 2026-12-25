import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const localChromium = "/usr/local/bin/chromium";
const executablePath = process.env.CHROMIUM_PATH || (existsSync(localChromium) ? localChromium : undefined);
const appPort = process.env.E2E_APP_PORT || "4173";
const measurementPort = process.env.E2E_MEASUREMENT_PORT || "4174";

export default defineConfig({
  testDir: "./e2e",
  projects: [
    { name: "app", testIgnore: "measurement.spec.ts" },
    { name: "measurement", testMatch: "measurement.spec.ts", use: { baseURL: `http://127.0.0.1:${measurementPort}/api-doctor/` } },
  ],
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${appPort}/api-doctor/`,
    headless: true,
    viewport: { width: 1440, height: 1000 },
    launchOptions: {
      executablePath,
      args: ["--no-sandbox"],
    },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: process.env.E2E_WEB_COMMAND || `npm run dev -- --port ${appPort}`,
      url: `http://127.0.0.1:${appPort}/api-doctor/`,
      reuseExistingServer: !process.env.CI,
      env: {
        VITE_OAUTH_CLIENT_ID: "oc_000000000000000000000000",
      },
    },
    {
      command: process.env.E2E_MEASUREMENT_WEB_COMMAND || `npm run dev -- --port ${measurementPort}`,
      url: `http://127.0.0.1:${measurementPort}/api-doctor/`,
      reuseExistingServer: !process.env.CI,
      env: {
        VITE_OAUTH_CLIENT_ID: "oc_000000000000000000000000",
        VITE_GA4_MEASUREMENT_ID: "G-TEST12345",
        VITE_GOOGLE_ADS_ID: "AW-123456789",
        VITE_MEASUREMENT_LINKER_DOMAINS: "hefu.hk,www.hefu.hk",
        VITE_MEASUREMENT_COOKIE_DOMAIN: "hefu.hk",
      },
    },
  ],
});
