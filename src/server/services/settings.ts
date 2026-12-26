import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { stores } from "@/server/db/schema";

export const updateStoreInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  currency: z.string().trim().length(3),
  timezone: z.string().trim().min(1).max(80),
  lowStockLimit: z.number().int().min(0).max(10000),
});

export async function updateStoreSettings(
  db: Database,
  storeId: string,
  rawInput: unknown,
) {
  const input = updateStoreInputSchema.parse(rawInput);
  try {
    Intl.DateTimeFormat("en-US", { timeZone: input.timezone });
  } catch {
    throw new Error("Choose a valid timezone, such as America/New_York.");
  }

  const [store] = await db
    .update(stores)
    .set({
      name: input.name,
      currency: input.currency.toUpperCase(),
      timezone: input.timezone,
      lowStockLimit: input.lowStockLimit,
      updatedAt: new Date(),
    })
    .where(eq(stores.id, storeId))
    .returning();

  if (!store) {
    throw new Error("Store not found.");
  }
  return store;
}
