import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { activity } from "@/server/db/schema";

export type RecentChange = {
  id: string;
  action: string;
  summary: string;
  createdAt: Date;
};

export async function getRecentChanges(
  db: Database,
  storeId: string,
  limit = 20,
): Promise<RecentChange[]> {
  z.number().int().min(1).max(50).parse(limit);

  const rows = await db
    .select({
      id: activity.id,
      action: activity.action,
      summary: activity.summary,
      createdAt: activity.createdAt,
    })
    .from(activity)
    .where(eq(activity.storeId, storeId))
    .orderBy(desc(activity.createdAt))
    .limit(limit);

  return rows;
}
