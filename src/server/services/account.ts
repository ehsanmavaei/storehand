import { eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { stores, user } from "@/server/db/schema";

export async function deleteOwnerAccount(
  db: Database,
  ownerId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(stores).where(eq(stores.ownerId, ownerId));
    await tx.delete(user).where(eq(user.id, ownerId));
  });
}
