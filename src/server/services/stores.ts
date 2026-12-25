import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { SAMPLE_STORE_NAME } from "@/server/db/seed";
import { stores } from "@/server/db/schema";

export const createStoreInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  currency: z.string().trim().length(3).default("USD"),
  timezone: z.string().trim().min(1).max(80).default("America/New_York"),
});

export type CreateStoreInput = z.input<typeof createStoreInputSchema>;

export async function getTemplateStore(db: Database) {
  const [store] = await db
    .select()
    .from(stores)
    .where(
      and(
        eq(stores.name, SAMPLE_STORE_NAME),
        eq(stores.isDemo, false),
        isNull(stores.ownerId),
      ),
    )
    .limit(1);

  return store ?? null;
}

export async function getStoreForOwner(db: Database, ownerId: string) {
  const [store] = await db
    .select()
    .from(stores)
    .where(eq(stores.ownerId, ownerId))
    .limit(1);

  return store ?? null;
}

export async function createStoreForOwner(
  db: Database,
  ownerId: string,
  rawInput: CreateStoreInput,
) {
  const input = createStoreInputSchema.parse(rawInput);
  const existing = await getStoreForOwner(db, ownerId);
  if (existing) {
    return existing;
  }

  const [store] = await db
    .insert(stores)
    .values({
      ownerId,
      name: input.name,
      currency: input.currency.toUpperCase(),
      timezone: input.timezone,
      lowStockLimit: 5,
      isDemo: false,
    })
    .returning();

  if (!store) {
    throw new Error("Could not create the store.");
  }

  return store;
}
