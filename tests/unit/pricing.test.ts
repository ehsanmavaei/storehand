import { describe, expect, it } from "vitest";
import { salePriceMinor } from "@/server/services/pricing";

describe("salePriceMinor", () => {
  const now = new Date("2026-12-25T12:00:00.000Z");

  it("returns the normal price when no discount is active", () => {
    expect(
      salePriceMinor(
        10000,
        [
          {
            percent: 20,
            startsAt: new Date("2026-12-26T00:00:00.000Z"),
            endsAt: new Date("2026-12-30T00:00:00.000Z"),
            cancelledAt: null,
          },
        ],
        now,
      ),
    ).toBe(10000);
  });

  it("computes the sale price while a discount is active", () => {
    expect(
      salePriceMinor(
        10000,
        [
          {
            percent: 20,
            startsAt: new Date("2026-12-20T00:00:00.000Z"),
            endsAt: new Date("2026-12-30T00:00:00.000Z"),
            cancelledAt: null,
          },
        ],
        now,
      ),
    ).toBe(8000);
  });

  it("ignores a cancelled discount", () => {
    expect(
      salePriceMinor(
        10000,
        [
          {
            percent: 20,
            startsAt: new Date("2026-12-20T00:00:00.000Z"),
            endsAt: new Date("2026-12-30T00:00:00.000Z"),
            cancelledAt: new Date("2026-12-24T00:00:00.000Z"),
          },
        ],
        now,
      ),
    ).toBe(10000);
  });
});
