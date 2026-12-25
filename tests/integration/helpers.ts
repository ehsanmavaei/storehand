import { sql } from "drizzle-orm";
import { closeDbPools, createDb, type Database } from "@/server/db/client";
import { migrateDatabase } from "@/server/db/migrate";
import {
  getTestDatabaseUrl,
  getTestMigrationUrl,
} from "@/server/db/test-database";

let migrated = false;

export async function getTestDb(): Promise<Database> {
  const migrationUrl = getTestMigrationUrl();
  const testUrl = getTestDatabaseUrl();

  if (!migrated) {
    await migrateDatabase(migrationUrl);
    migrated = true;
  }

  return createDb(testUrl);
}

export async function resetTestDatabase(db: Database): Promise<void> {
  getTestDatabaseUrl();
  await db.execute(sql`
    TRUNCATE TABLE
      account,
      activity,
      ai_keys,
      ai_usage,
      conversations,
      demo_limits,
      discounts,
      messages,
      order_items,
      orders,
      products,
      proposals,
      session,
      stores,
      "user",
      variants,
      verification
    RESTART IDENTITY CASCADE
  `);
}

export async function closeTestDb(): Promise<void> {
  await closeDbPools();
}
