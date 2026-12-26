import { config } from "dotenv";
import { sql } from "drizzle-orm";
import { closeDbPools, createDb } from "../../src/server/db/client";
import { migrateDatabase } from "../../src/server/db/migrate";
import { seedNorthlineStore } from "../../src/server/db/seed";
import {
  getTestDatabaseUrl,
  getTestMigrationUrl,
} from "../../src/server/db/test-database";

config({ path: ".env.local" });

export default async function globalSetup() {
  const testUrl = getTestDatabaseUrl();
  await migrateDatabase(getTestMigrationUrl());
  const db = createDb(testUrl);
  await db.execute(sql`
    TRUNCATE TABLE
      account, activity, ai_keys, ai_usage, conversations, demo_limits,
      discounts, messages, order_items, orders, products, proposals,
      session, stores, "user", variants, verification
    RESTART IDENTITY CASCADE
  `);
  await seedNorthlineStore(db, new Date());
  await closeDbPools();
}
