import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

const pools = new Map<string, Pool>();

export function createPool(connectionString: string): Pool {
  const existing = pools.get(connectionString);
  if (existing) {
    return existing;
  }

  const pool = new Pool({ connectionString });
  pools.set(connectionString, pool);
  return pool;
}

export function createDb(connectionString: string): Database {
  return drizzle({ client: createPool(connectionString), schema });
}

export function getDb(): Database {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL.");
  }
  return createDb(connectionString);
}

export async function closeDbPools(): Promise<void> {
  const closing = [...pools.values()].map((pool) => pool.end());
  pools.clear();
  await Promise.all(closing);
}
