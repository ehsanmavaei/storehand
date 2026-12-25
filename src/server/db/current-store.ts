import { eq } from "drizzle-orm";
import type { Database } from "./client";
import { SAMPLE_STORE_NAME } from "./seed";
import { stores } from "./schema";

export type CurrentStore = typeof stores.$inferSelect;

export async function getCurrentStore(db: Database): Promise<CurrentStore> {
  const [store] = await db
    .select()
    .from(stores)
    .where(eq(stores.name, SAMPLE_STORE_NAME))
    .limit(1);

  if (!store) {
    throw new Error(
      "The Northline sample store is not loaded. Run pnpm db:migrate and pnpm db:seed, then refresh this page.",
    );
  }

  return store;
}
