import { describe, expect, it } from "vitest";
import {
  parseOrderListParams,
  parseProductListParams,
} from "@/lib/list-params";

describe("list params", () => {
  it("reads product filters from the URL", () => {
    expect(
      parseProductListParams({
        q: "jacket",
        category: "Jackets",
        status: "active",
        sort: "stock",
        page: "2",
      }),
    ).toMatchObject({
      q: "jacket",
      category: "Jackets",
      status: "active",
      sort: "stock",
      page: 2,
    });
  });

  it("rejects an unknown order status", () => {
    expect(() => parseOrderListParams({ status: "shipped" })).toThrow();
  });
});
