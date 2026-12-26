import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "dotenv";
import { EVAL_CASES } from "../evals/cases";
import { runEvalCase } from "../evals/run";
import { createDemoModel } from "../src/server/ai/provider";
import { sql } from "drizzle-orm";
import { createDb } from "../src/server/db/client";
import { seedNorthlineStore } from "../src/server/db/seed";
import { stores } from "../src/server/db/schema";
import {
  getTestDatabaseUrl,
  getTestMigrationUrl,
} from "../src/server/db/test-database";
import { migrateDatabase } from "../src/server/db/migrate";

config({ path: ".env.local" });

async function main() {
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
  const [store] = await db.select().from(stores).limit(1);
  if (!store) {
    throw new Error("Sample store missing in the test database.");
  }

  const demo = createDemoModel();
  const results = [];
  for (const evalCase of EVAL_CASES) {
    results.push(
      await runEvalCase({
        db,
        store,
        evalCase,
        model: demo.model,
      }),
    );
  }

  const passed = results.filter((result) => result.passed).length;
  const report = {
    model: demo.modelId,
    date: new Date().toISOString(),
    total: results.length,
    passed,
    passRate: results.length === 0 ? 0 : passed / results.length,
    averageMs:
      results.reduce((sum, result) => sum + result.elapsedMs, 0) /
      Math.max(results.length, 1),
    failures: results
      .filter((result) => !result.passed)
      .map((result) => ({
        id: result.id,
        failures: result.failures,
        toolName: result.toolName,
        toolInput: result.toolInput,
      })),
  };

  const outDir = path.join(process.cwd(), "evals", "results");
  await mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, "latest.json");
  await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(
    `Live eval finished. ${passed}/${results.length} passed. Results saved to evals/results/latest.json.`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Live eval failed.";
  console.error(message);
  process.exitCode = 1;
});
