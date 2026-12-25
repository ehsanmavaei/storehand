import { sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { utcDay } from "@/server/demo/crypto";

export const DEMO_TOTAL_SCOPE = "demo-total";

export function demoVisitorScope(ipHash: string): string {
  return `demo-visitor:${ipHash}`;
}

export async function consumeDemoAiUsage(
  db: Database,
  options: {
    visitorScope: string;
    visitorLimit: number;
    totalLimit: number;
    now?: Date;
  },
): Promise<boolean> {
  const day = utcDay(options.now);

  return db.transaction(async (tx) => {
    await tx.execute(sql`
      INSERT INTO ai_usage (scope, day, requests)
      VALUES
        (${options.visitorScope}, ${day}, 0),
        (${DEMO_TOTAL_SCOPE}, ${day}, 0)
      ON CONFLICT (scope, day) DO NOTHING
    `);

    await tx.execute(sql`
      SELECT scope, requests
      FROM ai_usage
      WHERE day = ${day}
        AND scope IN (${options.visitorScope}, ${DEMO_TOTAL_SCOPE})
      FOR UPDATE
    `);

    const updated = await tx.execute(sql`
      UPDATE ai_usage AS usage
      SET requests = usage.requests + 1,
          updated_at = now()
      WHERE usage.day = ${day}
        AND usage.scope IN (${options.visitorScope}, ${DEMO_TOTAL_SCOPE})
        AND NOT EXISTS (
          SELECT 1
          FROM ai_usage AS blocked
          WHERE blocked.day = ${day}
            AND (
              (blocked.scope = ${options.visitorScope} AND blocked.requests >= ${options.visitorLimit})
              OR (blocked.scope = ${DEMO_TOTAL_SCOPE} AND blocked.requests >= ${options.totalLimit})
            )
        )
      RETURNING usage.scope
    `);

    return updated.rows.length === 2;
  });
}
