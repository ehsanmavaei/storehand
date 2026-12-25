import { describe, expect, it } from "vitest";
import {
  applyPercentDiscount,
  currencyDecimalPlaces,
  formatMoney,
  majorToMinor,
  minorToMajor,
} from "@/lib/money";

describe("money helpers", () => {
  it("uses each currency's own number of decimal places", () => {
    expect(currencyDecimalPlaces("USD")).toBe(2);
    expect(currencyDecimalPlaces("JPY")).toBe(0);
    expect(currencyDecimalPlaces("KWD")).toBe(3);
  });

  it("converts between major and minor units without decimals in storage", () => {
    expect(majorToMinor(19.99, "USD")).toBe(1999);
    expect(majorToMinor(1500, "JPY")).toBe(1500);
    expect(minorToMajor(1999, "USD")).toBe(19.99);
  });

  it("applies a whole-percent discount and rounds to minor units", () => {
    expect(applyPercentDiscount(1999, 20)).toBe(1599);
    expect(applyPercentDiscount(1000, 15)).toBe(850);
  });

  it("formats money for display", () => {
    expect(formatMoney(1999, "USD")).toBe("$19.99");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
  });
});
