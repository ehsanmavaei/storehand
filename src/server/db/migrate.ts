import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { createDb, closeDbPools } from "./client";

export async function migrateDatabase(connectionString: string): Promise<void> {
  const db = createDb(connectionString);
  await migrate(db, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
}

export async function migrateAndClose(connectionString: string): Promise<void> {
  try {
    await migrateDatabase(connectionString);
  } finally {
    await closeDbPools();
  }
}
