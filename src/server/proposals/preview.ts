import { and, eq, inArray, isNull } from "drizzle-orm";
import { addZonedDays, zonedLocalTimeToUtc } from "@/lib/dates";
import { applyPercentDiscount } from "@/lib/money";
import type { Database } from "@/server/db/client";
import { discounts } from "@/server/db/schema";
import type { AssistantStore } from "@/server/ai/tools";
import { selectProposalProducts, type SelectedProduct } from "./select";
import {
  ProposalError,
  type ProposalItem,
  type ProposalPreview,
} from "./types";

function parseIsoDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) {
    throw new ProposalError("Dates must use YYYY-MM-DD in the store timezone.");
  }
  return { year, month, day };
}

export function zonedDateStart(value: string, timeZone: string): Date {
  return zonedLocalTimeToUtc(
    { ...parseIsoDate(value), hour: 0, minute: 0, second: 0 },
    timeZone,
  );
}

export function zonedDateEndExclusive(value: string, timeZone: string): Date {
  return addZonedDays(zonedDateStart(value, timeZone), 1, timeZone);
}

async function activeDiscounts(
  db: Database,
  storeId: string,
  productIds: string[],
  now: Date,
) {
  if (productIds.length === 0) {
    return [];
  }
  return db
    .select()
    .from(discounts)
    .where(
      and(
        eq(discounts.storeId, storeId),
        inArray(discounts.productId, productIds),
        isNull(discounts.cancelledAt),
      ),
    )
    .then((rows) =>
      rows.filter((row) => row.startsAt <= now && row.endsAt > now),
    );
}

function salePrice(
  priceMinor: number,
  productId: string,
  active: Array<{ productId: string; percent: number }>,
) {
  const discount = active.find((row) => row.productId === productId);
  return discount ? applyPercentDiscount(priceMinor, discount.percent) : priceMinor;
}

function basePreview(
  store: AssistantStore,
  title: string,
  items: ProposalItem[],
  extra: Partial<ProposalPreview> = {},
): ProposalPreview {
  return {
    title,
    timezone: store.timezone,
    currency: store.currency,
    items,
    itemCount: new Set(items.map((item) => item.productId)).size,
    changeCount: items.length,
    ...extra,
  };
}

export async function buildDiscountPreview(
  db: Database,
  store: AssistantStore,
  input: {
    percent: number;
    productIds?: string[];
    query?: string;
    category?: string;
    startDate: string;
    endDate: string;
  },
  now: Date,
): Promise<ProposalPreview> {
  if (!Number.isInteger(input.percent) || input.percent < 1 || input.percent > 90) {
    throw new ProposalError("Discount percent must be a whole number from 1 to 90.");
  }
  const startsAt = zonedDateStart(input.startDate, store.timezone);
  const endsAt = zonedDateEndExclusive(input.endDate, store.timezone);
  if (endsAt <= startsAt) {
    throw new ProposalError("The end date must be on or after the start date.");
  }

  const selected = await selectProposalProducts(db, store.id, input);
  const current = await activeDiscounts(
    db,
    store.id,
    selected.map((product) => product.id),
    now,
  );

  const items: ProposalItem[] = selected.flatMap((product) =>
    product.variants.map((variant) => {
      const oldSale = salePrice(variant.priceMinor, product.id, current);
      return {
        productId: product.id,
        productName: product.name,
        productVersion: product.version,
        variantId: variant.id,
        variantTitle: variant.title,
        sku: variant.sku,
        variantVersion: variant.version,
        oldPriceMinor: variant.priceMinor,
        newPriceMinor: variant.priceMinor,
        oldSalePriceMinor: oldSale,
        newSalePriceMinor: applyPercentDiscount(variant.priceMinor, input.percent),
      };
    }),
  );

  const productCount = selected.length;
  const group = input.category?.trim()
    ? input.category.trim().toLowerCase()
    : "product";
  const titleGroup =
    productCount === 1
      ? selected[0]?.name ?? "1 product"
      : `${productCount} ${group === "product" ? "products" : group}`;
  return basePreview(
    store,
    `${input.percent}% off ${titleGroup}`,
    items,
    {
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      warning:
        input.percent > 50
          ? `This discount is ${input.percent}%, which is more than 50%.`
          : undefined,
      discount: {
        percent: input.percent,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        productIds: selected.map((product) => product.id),
      },
      changeCount: productCount,
    },
  );
}

function nextPrice(priceMinor: number, input: { newPriceMinor?: number; percentChange?: number }) {
  if (input.newPriceMinor !== undefined) {
    if (!Number.isInteger(input.newPriceMinor) || input.newPriceMinor < 0) {
      throw new ProposalError("The new price must be a whole number of minor units.");
    }
    return input.newPriceMinor;
  }
  if (input.percentChange === undefined || !Number.isInteger(input.percentChange) || input.percentChange === 0) {
    throw new ProposalError("Give a new price or a whole percent change.");
  }
  const next = Math.round((priceMinor * (100 + input.percentChange)) / 100);
  if (next < 0) {
    throw new ProposalError("A price cannot go below zero.");
  }
  return next;
}

export async function buildPricePreview(
  db: Database,
  store: AssistantStore,
  input: {
    productIds?: string[];
    query?: string;
    category?: string;
    newPriceMinor?: number;
    percentChange?: number;
  },
  now: Date,
): Promise<ProposalPreview> {
  const selected = await selectProposalProducts(db, store.id, input);
  const current = await activeDiscounts(
    db,
    store.id,
    selected.map((product) => product.id),
    now,
  );
  const items: ProposalItem[] = selected.flatMap((product) =>
    product.variants.map((variant) => {
      const newPrice = nextPrice(variant.priceMinor, input);
      return {
        productId: product.id,
        productName: product.name,
        productVersion: product.version,
        variantId: variant.id,
        variantTitle: variant.title,
        sku: variant.sku,
        variantVersion: variant.version,
        oldPriceMinor: variant.priceMinor,
        newPriceMinor: newPrice,
        oldSalePriceMinor: salePrice(variant.priceMinor, product.id, current),
        newSalePriceMinor: salePrice(newPrice, product.id, current),
      };
    }),
  );
  const unusual = items.some(
    (item) =>
      item.oldPriceMinor &&
      item.newPriceMinor !== undefined &&
      (item.newPriceMinor < item.oldPriceMinor * 0.5 ||
        item.newPriceMinor > item.oldPriceMinor * 1.5),
  );
  return basePreview(
    store,
    `Change prices for ${selected.length} product${selected.length === 1 ? "" : "s"}`,
    items,
    {
      warning: unusual
        ? "At least one price changes by more than 50%."
        : undefined,
    },
  );
}

export async function buildStockPreview(
  db: Database,
  store: AssistantStore,
  input: {
    productIds?: string[];
    query?: string;
    category?: string;
    sku?: string;
    setStock?: number;
    adjustBy?: number;
  },
): Promise<ProposalPreview> {
  if (
    (input.setStock === undefined && input.adjustBy === undefined) ||
    (input.setStock !== undefined && input.adjustBy !== undefined)
  ) {
    throw new ProposalError("Set a stock number or say how much to add or remove.");
  }
  const selected = await selectProposalProducts(db, store.id, input);
  const items: ProposalItem[] = [];
  for (const product of selected) {
    const variants = input.sku
      ? product.variants.filter((variant) => variant.sku === input.sku)
      : product.variants;
    if (input.sku && variants.length === 0) {
      continue;
    }
    if (!input.sku && product.variants.length > 1 && selected.length === 1) {
      throw new ProposalError(
        "This product has more than one variant. Name the SKU before changing stock.",
      );
    }
    for (const variant of variants) {
      const newStock =
        input.setStock !== undefined
          ? input.setStock
          : variant.stock + (input.adjustBy ?? 0);
      if (!Number.isInteger(newStock) || newStock < 0) {
        throw new ProposalError("Stock cannot go below zero.");
      }
      items.push({
        productId: product.id,
        productName: product.name,
        productVersion: product.version,
        variantId: variant.id,
        variantTitle: variant.title,
        sku: variant.sku,
        variantVersion: variant.version,
        oldStock: variant.stock,
        newStock,
      });
    }
  }
  if (items.length === 0) {
    throw new ProposalError("No matching variants were found for that stock change.");
  }
  return basePreview(
    store,
    `Change stock for ${items.length} variant${items.length === 1 ? "" : "s"}`,
    items,
  );
}

const statusMap = {
  publish: "active",
  unpublish: "draft",
  archive: "archived",
} as const;

export async function buildStatusPreview(
  db: Database,
  store: AssistantStore,
  input: {
    productIds?: string[];
    query?: string;
    category?: string;
    action: "publish" | "unpublish" | "archive";
  },
): Promise<ProposalPreview> {
  const selected = await selectProposalProducts(db, store.id, input);
  const newStatus = statusMap[input.action];
  const items = selected.map((product) => ({
    productId: product.id,
    productName: product.name,
    productVersion: product.version,
    oldStatus: product.status,
    newStatus,
  }));
  return basePreview(
    store,
    `${input.action === "publish" ? "Publish" : input.action === "unpublish" ? "Unpublish" : "Archive"} ${selected.length} product${selected.length === 1 ? "" : "s"}`,
    items,
  );
}

export async function buildDescriptionPreview(
  db: Database,
  store: AssistantStore,
  input: {
    productId?: string;
    query?: string;
    description: string;
  },
): Promise<ProposalPreview> {
  const selected = await selectProposalProducts(db, store.id, {
    productIds: input.productId ? [input.productId] : undefined,
    query: input.query,
  });
  if (selected.length !== 1) {
    throw new ProposalError(
      "That description could match more than one product. Ask which product to change.",
    );
  }
  const product = selected[0] as SelectedProduct;
  const description = input.description.trim();
  if (!description) {
    throw new ProposalError("The new description cannot be empty.");
  }
  return basePreview(store, `Change the description of ${product.name}`, [
    {
      productId: product.id,
      productName: product.name,
      productVersion: product.version,
      oldDescription: product.description,
      newDescription: description,
    },
  ]);
}
