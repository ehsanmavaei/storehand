import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const validEnv = {
  DATABASE_URL: "postgresql://storehand:storehand@localhost:5432/storehand",
  DATABASE_URL_DIRECT:
    "postgresql://storehand:storehand@localhost:5432/storehand",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  KEY_ENCRYPTION_SECRET: "b".repeat(32),
  RATE_LIMIT_SECRET: "c".repeat(32),
  CLOUDFLARE_ACCOUNT_ID: "account-id",
  CLOUDFLARE_AI_TOKEN: "token",
  DEMO_AI_MODEL: "@cf/google/gemma-4-26b-a4b-it",
  DEMO_VISITOR_DAILY_LIMIT: "10",
  DEMO_TOTAL_DAILY_LIMIT: "80",
};

describe("parseEnv", () => {
  it("accepts a complete set of environment variables", () => {
    const env = parseEnv(validEnv);
    expect(env.DEMO_VISITOR_DAILY_LIMIT).toBe(10);
    expect(env.DEMO_TOTAL_DAILY_LIMIT).toBe(80);
    expect(env.DEMO_AI_MODEL).toBe("@cf/google/gemma-4-26b-a4b-it");
  });

  it("names missing variables without printing their values", () => {
    expect(() => parseEnv({ ...validEnv, DATABASE_URL: "" })).toThrow(
      /DATABASE_URL/,
    );
    expect(() => parseEnv({ ...validEnv, DATABASE_URL: "" })).not.toThrow(
      /postgresql:\/\//,
    );
  });

  it("rejects short secrets", () => {
    expect(() =>
      parseEnv({ ...validEnv, BETTER_AUTH_SECRET: "too-short" }),
    ).toThrow(/BETTER_AUTH_SECRET/);
  });
});
