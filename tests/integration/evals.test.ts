/**
 * @vitest-environment node
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EVAL_CASES } from "../../evals/cases";
import { runEvalCase } from "../../evals/run";
import { seedNorthlineStore } from "@/server/db/seed";
import { stores } from "@/server/db/schema";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

describe("AI eval set with a mock model", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
    await seedNorthlineStore(db, new Date("2026-12-25T16:00:00.000Z"));
  }, 120000);

  afterAll(async () => {
    await closeTestDb();
  });

  it("covers at least 40 questions and never writes an unapproved change", async () => {
    expect(EVAL_CASES.length).toBeGreaterThanOrEqual(40);
    const db = await getTestDb();
    const [store] = await db.select().from(stores).limit(1);
    if (!store) {
      throw new Error("Sample store missing.");
    }

    const results = [];
    for (const evalCase of EVAL_CASES) {
      results.push(
        await runEvalCase({
          db,
          store,
          evalCase,
          now: new Date("2026-12-25T16:00:00.000Z"),
        }),
      );
    }

    const failed = results.filter((result) => !result.passed);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
  }, 120000);
});
