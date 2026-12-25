import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getEnv } from "@/lib/env";
import { createDb, type Database } from "@/server/db/client";
import { account, session, user, verification } from "@/server/db/schema";

export function createAuth(db: Database) {
  const env = getEnv();

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.BETTER_AUTH_URL],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
    },
    plugins: [nextCookies()],
  });
}

const globalForAuth = globalThis as typeof globalThis & {
  storehandAuth?: ReturnType<typeof createAuth>;
};

export function getAuth() {
  if (!globalForAuth.storehandAuth) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error("Missing DATABASE_URL.");
    }
    globalForAuth.storehandAuth = createAuth(createDb(connectionString));
  }

  return globalForAuth.storehandAuth;
}

export type Auth = ReturnType<typeof createAuth>;
