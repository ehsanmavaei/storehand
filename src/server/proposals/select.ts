import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { products, variants } from "@/server/db/schema";
import { MAX_PROPOSAL_PRODUCTS, ProposalError } from "./types";

export type SelectedProduct = {
  id: string;
  name: string;
  description: string;
  category: string;
  status: "draft" | "active" | "archived";
  version: number;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    priceMinor: number;
    stock: number;
    version: number;
  }>;
};

export async function selectProposalProducts(
  db: Database,
  storeId: string,
  input: {
    productIds?: string[];
    query?: string;
    category?: string;
  },
): Promise<SelectedProduct[]> {
  const filters = [eq(products.storeId, storeId)];

  if (input.productIds && input.productIds.length > 0) {
    filters.push(inArray(products.id, input.productIds));
  } else {
    if (input.query) {
      const pattern = `%${input.query}%`;
      const textFilter = or(
        ilike(products.name, pattern),
        ilike(products.description, pattern),
      );
      if (textFilter) {
        filters.push(textFilter);
      }
    }
    if (input.category) {
      filters.push(eq(products.category, input.category));
    }
    if (!input.query && !input.category) {
      throw new ProposalError(
        "Name the products, a search, or a category before preparing a change.",
      );
    }
  }

  const matched = await db
    .select()
    .from(products)
    .where(and(...filters))
    .orderBy(asc(products.name))
    .limit(MAX_PROPOSAL_PRODUCTS + 1);

  if (matched.length === 0) {
    throw new ProposalError("No matching products were found in this store.");
  }
  if (matched.length > MAX_PROPOSAL_PRODUCTS) {
    throw new ProposalError(
      `A proposal can include at most ${MAX_PROPOSAL_PRODUCTS} products. Narrow the request.`,
    );
  }

  const productIds = matched.map((product) => product.id);
  const matchedVariants = await db
    .select()
    .from(variants)
    .where(and(eq(variants.storeId, storeId), inArray(variants.productId, productIds)))
    .orderBy(asc(variants.sku));

  return matched.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    status: product.status,
    version: product.version,
    variants: matchedVariants
      .filter((variant) => variant.productId === product.id)
      .map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        title: variant.title,
        priceMinor: variant.priceMinor,
        stock: variant.stock,
        version: variant.version,
      })),
  }));
}
