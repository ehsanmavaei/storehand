import { describe, expect, it } from "vitest";
import {
  CSV_MAX_BYTES,
  CSV_MAX_ROWS,
  neutralizeCsvCell,
  parseCsv,
  toCsv,
} from "@/server/csv/parse";
import { previewProductCsv } from "@/server/csv/products";

describe("CSV helpers", () => {
  it("neutralizes spreadsheet formula cells on export", () => {
    expect(neutralizeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(neutralizeCsvCell("+1+1")).toBe("'+1+1");
    expect(neutralizeCsvCell("-2+3")).toBe("'-2+3");
    expect(neutralizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    const csv = toCsv([
      ["name", "sku"],
      ["=HYPERLINK(\"http://evil\")", "SAFE-1"],
    ]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
  });

  it("rejects oversized files and too many rows", () => {
    const header =
      "name,description,category,status,sku,variant_title,price,stock\n";
    const row = "Shirt,Soft,Shirts,active,SKU-1,M,10.00,2\n";
    expect(() =>
      previewProductCsv(header + row, CSV_MAX_BYTES + 1, "USD"),
    ).toThrow(/2 MB/);

    const many = header + row.repeat(CSV_MAX_ROWS + 1);
    expect(() => previewProductCsv(many, many.length, "USD")).toThrow(/2,000/);
  });

  it("parses quoted commas", () => {
    expect(parseCsv('name,note\n"Shirt, linen",ok\n')).toEqual([
      ["name", "note"],
      ["Shirt, linen", "ok"],
    ]);
  });
});
