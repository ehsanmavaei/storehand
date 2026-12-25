import { describe, expect, it } from "vitest";
import { assertSafeTestDatabaseUrl } from "@/server/db/test-database";

describe("assertSafeTestDatabaseUrl", () => {
  it("accepts the dedicated test database", () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        "postgresql://storehand:storehand@localhost:5432/storehand_test",
        "postgresql://storehand:storehand@localhost:5432/storehand",
      ),
    ).not.toThrow();
  });

  it("refuses to run tests against the development database", () => {
    expect(() =>
      assertSafeTestDatabaseUrl(
        "postgresql://storehand:storehand@localhost:5432/storehand",
        "postgresql://storehand:storehand@localhost:5432/storehand",
      ),
    ).toThrow(/storehand_test/);
  });
});
