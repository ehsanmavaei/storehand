import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { majorToMinor } from "@/lib/money";
import type { Database } from "@/server/db/client";
import type { CurrentStore } from "@/server/db/current-store";
import { activity, products, variants } from "@/server/db/schema";

export class CreateProductError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreateProductError";
  }
}

export const createProductInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a product name.").max(120),
  category: z.string().trim().min(1, "Enter a category.").max(80),
  status: z.enum(["draft", "active"], {
    error: "Status must be draft or active.",
  }),
  description: z.string().trim().max(2000).default(""),
  sku: z.string().trim().min(1, "Enter a SKU.").max(80),
  variantTitle: z.string().trim().min(1, "Enter a variant title.").max(80),
  price: z
    .number({ error: "Enter a price." })
    .finite("Enter a price.")
    .nonnegative("Price cannot be negative."),
  stock: z
    .number({ error: "Enter the stock." })
    .int("Stock must be a whole number.")
    .nonnegative("Stock cannot be negative."),
});

export type CreateProductInput = z.infer<typeof createProductInputSchema>;

function json(body: unknown, status: number) {
  return { status, body };
}

function firstZodMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the product details and try again.";
}

export async function createProduct(
  db: Database,
  store: CurrentStore,
  rawInput: unknown,
) {
  const parsed = createProductInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CreateProductError(firstZodMessage(parsed.error));
  }

  const input = parsed.data;
  const priceMinor = majorToMinor(input.price, store.currency);

  return db.transaction(async (tx) => {
    const [existingSku] = await tx
      .select({ id: variants.id })
      .from(variants)
      .where(and(eq(variants.storeId, store.id), eq(variants.sku, input.sku)))
      .limit(1);

    if (existingSku) {
      throw new CreateProductError(
        `SKU ${input.sku} is already used in this store.`,
      );
    }

    const [product] = await tx
      .insert(products)
      .values({
        storeId: store.id,
        name: input.name,
        description: input.description,
        category: input.category,
        status: input.status,
      })
      .returning();

    if (!product) {
      throw new CreateProductError("The product could not be saved.");
    }

    const [variant] = await tx
      .insert(variants)
      .values({
        storeId: store.id,
        productId: product.id,
        sku: input.sku,
        title: input.variantTitle,
        priceMinor,
        stock: input.stock,
      })
      .returning();

    if (!variant) {
      throw new CreateProductError("The product could not be saved.");
    }

    await tx.insert(activity).values({
      storeId: store.id,
      action: "create_product",
      summary: `Added ${product.name}`,
      before: [],
      after: [
        {
          productId: product.id,
          productName: product.name,
          variantId: variant.id,
          variantTitle: variant.title,
          newPriceMinor: variant.priceMinor,
          newStock: variant.stock,
          newStatus: product.status,
        },
      ],
    });

    return { productId: product.id, variantId: variant.id, priceMinor };
  });
}

export async function createProductApi(
  db: Database,
  store: CurrentStore | null,
  body: unknown,
) {
  if (!store) {
    return json({ error: "Not found." }, 404);
  }

  try {
    const created = await createProduct(db, store, body);
    return json({ productId: created.productId }, 201);
  } catch (error) {
    if (error instanceof CreateProductError) {
      return json({ error: error.message }, 400);
    }
    throw error;
  }
}
