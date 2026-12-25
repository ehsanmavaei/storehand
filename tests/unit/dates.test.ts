import { describe, expect, it } from "vitest";
import {
  isWithinRange,
  lastNDaysRange,
  startOfZonedDay,
} from "@/lib/dates";

describe("date helpers", () => {
  it("starts a New York day at the correct UTC instant", () => {
    const now = new Date("2026-12-25T15:30:00.000Z");
    expect(startOfZonedDay(now, "America/New_York").toISOString()).toBe(
      "2026-12-25T05:00:00.000Z",
    );
  });

  it("builds a last-30-days range that includes today in the store timezone", () => {
    const now = new Date("2026-12-25T15:30:00.000Z");
    const range = lastNDaysRange(30, now, "America/New_York");

    expect(range.start.toISOString()).toBe("2026-11-26T05:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-26T05:00:00.000Z");
    expect(isWithinRange(new Date("2026-11-26T05:00:00.000Z"), range)).toBe(true);
    expect(isWithinRange(new Date("2026-11-26T04:59:59.000Z"), range)).toBe(
      false,
    );
    expect(isWithinRange(new Date("2026-12-26T05:00:00.000Z"), range)).toBe(
      false,
    );
  });
});
