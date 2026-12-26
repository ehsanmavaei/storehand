import { and, eq } from "drizzle-orm";
import { majorToMinor, minorToMajor } from "@/lib/money";
import type { Database } from "@/server/db/client";
import { products, variants } from "@/server/db/schema";
import {
  assertCsvLimits,
  CsvError,
  parseCsv,
  toCsv,
} from "./parse";

export const PRODUCT_CSV_HEADERS = [
  "name",
  "description",
  "category",
  "status",
  "sku",
  "variant_title",
  "price",
  "stock",
] as const;

export type ProductCsvRow = {
  rowNumber: number;
  name: string;
  description: string;
  category: string;
  status: "draft" | "active" | "archived";
  sku: string;
  variantTitle: string;
  priceMinor: number;
  stock: number;
};

export type CsvPreview<T> = {
  rows: T[];
  errors: Array<{ rowNumber: number; message: string }>;
};

function headerIndex(headers: string[], name: string): number {
  return headers.findIndex((header) => header.trim().toLowerCase() === name);
}

export function previewProductCsv(
  text: string,
  bytes: number,
  currency: string,
): CsvPreview<ProductCsvRow> {
  const table = parseCsv(text);
  if (table.length === 0) {
    throw new CsvError("The CSV file is empty.");
  }
  const headers = table[0] ?? [];
  const indexes = Object.fromEntries(
    PRODUCT_CSV_HEADERS.map((header) => [header, headerIndex(headers, header)]),
  ) as Record<(typeof PRODUCT_CSV_HEADERS)[number], number>;

  for (const header of PRODUCT_CSV_HEADERS) {
    if (indexes[header] < 0) {
      throw new CsvError(`The products CSV needs a ${header} column.`);
    }
  }

  const dataRows = table.slice(1);
  assertCsvLimits(bytes, dataRows.length);

  const rows: ProductCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];
  const seenSkus = new Set<string>();

  dataRows.forEach((cells, index) => {
    const rowNumber = index + 2;
    const name = (cells[indexes.name] ?? "").trim();
    const description = (cells[indexes.description] ?? "").trim();
    const category = (cells[indexes.category] ?? "").trim();
    const status = (cells[indexes.status] ?? "").trim().toLowerCase();
    const sku = (cells[indexes.sku] ?? "").trim();
    const variantTitle = (cells[indexes.variant_title] ?? "").trim();
    const priceRaw = (cells[indexes.price] ?? "").trim();
    const stockRaw = (cells[indexes.stock] ?? "").trim();

    if (!name || !category || !sku || !variantTitle) {
      errors.push({
        rowNumber,
        message: "Name, category, SKU and variant title are required.",
      });
      return;
    }
    if (status !== "draft" && status !== "active" && status !== "archived") {
      errors.push({
        rowNumber,
        message: "Status must be draft, active or archived.",
      });
      return;
    }
    const price = Number(priceRaw);
    const stock = Number(stockRaw);
    if (!Number.isFinite(price) || price < 0) {
      errors.push({ rowNumber, message: "Price must be zero or more." });
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      errors.push({ rowNumber, message: "Stock must be a whole number, zero or more." });
      return;
    }
    if (seenSkus.has(sku)) {
      errors.push({ rowNumber, message: `SKU ${sku} appears more than once.` });
      return;
    }
    seenSkus.add(sku);

    rows.push({
      rowNumber,
      name,
      description,
      category,
      status,
      sku,
      variantTitle,
      priceMinor: majorToMinor(price, currency),
      stock,
    });
  });

  return { rows, errors };
}

export async function importProductCsv(
  db: Database,
  storeId: string,
  preview: CsvPreview<ProductCsvRow>,
): Promise<{ imported: number }> {
  if (preview.errors.length > 0) {
    throw new CsvError("Fix every row error before saving. Nothing was imported.");
  }
  if (preview.rows.length === 0) {
    throw new CsvError("There are no product rows to import.");
  }

  await db.transaction(async (tx) => {
    for (const row of preview.rows) {
      const [existingVariant] = await tx
        .select()
        .from(variants)
        .where(and(eq(variants.storeId, storeId), eq(variants.sku, row.sku)))
        .limit(1);

      if (existingVariant) {
        const [existingProduct] = await tx
          .select({ version: products.version })
          .from(products)
          .where(
            and(eq(products.storeId, storeId), eq(products.id, existingVariant.productId)),
          )
          .limit(1);
        await tx
          .update(products)
          .set({
            name: row.name,
            description: row.description,
            category: row.category,
            status: row.status,
            version: (existingProduct?.version ?? 1) + 1,
            updatedAt: new Date(),
          })
          .where(
            and(eq(products.storeId, storeId), eq(products.id, existingVariant.productId)),
          );
        await tx
          .update(variants)
          .set({
            title: row.variantTitle,
            priceMinor: row.priceMinor,
            stock: row.stock,
            version: existingVariant.version + 1,
            updatedAt: new Date(),
          })
          .where(and(eq(variants.storeId, storeId), eq(variants.id, existingVariant.id)));
        continue;
      }

      const [existingProduct] = await tx
        .select()
        .from(products)
        .where(
          and(
            eq(products.storeId, storeId),
            eq(products.name, row.name),
            eq(products.category, row.category),
          ),
        )
        .limit(1);

      const productId =
        existingProduct?.id ??
        (
          await tx
            .insert(products)
            .values({
              storeId,
              name: row.name,
              description: row.description,
              category: row.category,
              status: row.status,
            })
            .returning({ id: products.id })
        )[0]?.id;

      if (!productId) {
        throw new CsvError(`Row ${row.rowNumber} could not be saved.`);
      }

      await tx.insert(variants).values({
        storeId,
        productId,
        sku: row.sku,
        title: row.variantTitle,
        priceMinor: row.priceMinor,
        stock: row.stock,
      });
    }
  });

  return { imported: preview.rows.length };
}

export async function exportProductCsv(
  db: Database,
  storeId: string,
  currency: string,
): Promise<string> {
  const productRows = await db
    .select()
    .from(products)
    .where(eq(products.storeId, storeId));
  const variantRows = await db
    .select()
    .from(variants)
    .where(eq(variants.storeId, storeId));

  const rows: string[][] = [[...PRODUCT_CSV_HEADERS]];
  for (const product of productRows) {
    for (const variant of variantRows.filter((row) => row.productId === product.id)) {
      rows.push([
        product.name,
        product.description,
        product.category,
        product.status,
        variant.sku,
        variant.title,
        String(minorToMajor(variant.priceMinor, currency)),
        String(variant.stock),
      ]);
    }
  }
  return toCsv(rows);
}

export function productTemplateCsv(): string {
  return toCsv([
    [...PRODUCT_CSV_HEADERS],
    [
      "Linen Camp Shirt",
      "A breathable linen shirt.",
      "Shirts",
      "active",
      "LINEN-WHT-M",
      "White / M",
      "68.00",
      "12",
    ],
  ]);
}
