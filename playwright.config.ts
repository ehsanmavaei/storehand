import { config } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

config({ path: ".env.local" });

const baseURL = "http://localhost:3001";
const useSystemEdge = !process.env.CI;

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
if (!testDatabaseUrl) {
  throw new Error(
    "Missing TEST_DATABASE_URL. Browser tests use the test database so development data is never erased.",
  );
}

const testEnv = {
  DATABASE_URL: testDatabaseUrl,
  DATABASE_URL_DIRECT: testDatabaseUrl,
  BETTER_AUTH_SECRET:
    process.env.BETTER_AUTH_SECRET ?? "playwright-better-auth-secret-value",
  BETTER_AUTH_URL: baseURL,
  KEY_ENCRYPTION_SECRET:
    process.env.KEY_ENCRYPTION_SECRET ?? "playwright-key-encryption-secret-val",
  RATE_LIMIT_SECRET:
    process.env.RATE_LIMIT_SECRET ?? "playwright-rate-limit-secret-value!",
  CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID ?? "playwright-account",
  CLOUDFLARE_AI_TOKEN: process.env.CLOUDFLARE_AI_TOKEN ?? "playwright-token",
  DEMO_AI_MODEL: process.env.DEMO_AI_MODEL ?? "@cf/google/gemma-4-26b-a4b-it",
  DEMO_VISITOR_DAILY_LIMIT: "200",
  DEMO_TOTAL_DAILY_LIMIT: "2000",
  E2E_MOCK_AI: "1",
};

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm start --port 3001",
    url: baseURL,
    reuseExistingServer: false,
    env: testEnv,
    timeout: 120000,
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
