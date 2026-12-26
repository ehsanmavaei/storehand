import { describe, expect, it } from "vitest";
import { createProductInputSchema } from "@/server/services/create-product";

const valid = {
  name: "Linen Camp Shirt",
  category: "Shirts",
  status: "draft" as const,
  description: "A breathable linen shirt.",
  sku: "LINEN-WHT-M",
  variantTitle: "White / M",
  price: 68,
  stock: 12,
};

describe("create product input", () => {
  it("accepts a complete product and first variant", () => {
    expect(createProductInputSchema.parse(valid)).toMatchObject(valid);
  });

  it("rejects a negative price", () => {
    const result = createProductInputSchema.safeParse({ ...valid, price: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects negative stock", () => {
    const result = createProductInputSchema.safeParse({ ...valid, stock: -4 });
    expect(result.success).toBe(false);
  });
});
