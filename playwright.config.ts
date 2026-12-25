import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3000";
const useSystemEdge = !process.env.CI;

const testEnv = {
  DATABASE_URL: "postgresql://storehand:storehand@localhost:5432/storehand",
  DATABASE_URL_DIRECT:
    "postgresql://storehand:storehand@localhost:5432/storehand",
  BETTER_AUTH_SECRET: "playwright-better-auth-secret-value",
  BETTER_AUTH_URL: "http://localhost:3000",
  KEY_ENCRYPTION_SECRET: "playwright-key-encryption-secret-val",
  RATE_LIMIT_SECRET: "playwright-rate-limit-secret-value!",
  CLOUDFLARE_ACCOUNT_ID: "playwright-account",
  CLOUDFLARE_AI_TOKEN: "playwright-token",
  DEMO_AI_MODEL: "@cf/google/gemma-4-26b-a4b-it",
  DEMO_VISITOR_DAILY_LIMIT: "10",
  DEMO_TOTAL_DAILY_LIMIT: "80",
};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    env: testEnv,
  },
  projects: [
    useSystemEdge
      ? {
          name: "msedge",
          use: { ...devices["Desktop Edge"], channel: "msedge" },
        }
      : {
          name: "chromium",
          use: { ...devices["Desktop Chrome"] },
        },
  ],
});
