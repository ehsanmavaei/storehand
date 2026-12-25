import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

const envSchema = z.object({
  DATABASE_URL: nonEmpty,
  DATABASE_URL_DIRECT: nonEmpty,
  BETTER_AUTH_SECRET: nonEmpty.min(32),
  BETTER_AUTH_URL: z.url(),
  KEY_ENCRYPTION_SECRET: nonEmpty.min(32),
  RATE_LIMIT_SECRET: nonEmpty.min(32),
  CLOUDFLARE_ACCOUNT_ID: nonEmpty,
  CLOUDFLARE_AI_TOKEN: nonEmpty,
  DEMO_AI_MODEL: nonEmpty,
  DEMO_VISITOR_DAILY_LIMIT: z.coerce.number().int().positive(),
  DEMO_TOTAL_DAILY_LIMIT: z.coerce.number().int().positive(),
});

export type Env = z.infer<typeof envSchema>;

export const ENV_KEYS = [
  "DATABASE_URL",
  "DATABASE_URL_DIRECT",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "KEY_ENCRYPTION_SECRET",
  "RATE_LIMIT_SECRET",
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_AI_TOKEN",
  "DEMO_AI_MODEL",
  "DEMO_VISITOR_DAILY_LIMIT",
  "DEMO_TOTAL_DAILY_LIMIT",
] as const;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const names = [
      ...new Set(
        result.error.issues
          .map((issue) => issue.path[0])
          .filter((name): name is string => typeof name === "string"),
      ),
    ];

    throw new Error(
      `Missing or invalid environment variables: ${names.join(", ")}. Copy .env.example to .env.local and fill every value.`,
    );
  }

  return result.data;
}

export function getEnv(): Env {
  return parseEnv(process.env);
}
