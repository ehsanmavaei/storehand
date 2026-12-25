import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { discounts, products, variants } from "@/server/db/schema";
import type { AssistantStore } from "@/server/ai/tools";
import { getProposalForStore, savePendingProposal } from "./store";
import {
  ProposalError,
  type ProposalItem,
  type ProposalPreview,
  type ProposalRecord,
} from "./types";

async function currentMatchesAfter(
  db: Database,
  storeId: string,
  original: ProposalRecord,
): Promise<string | null> {
  const preview = original.preview;
  const productIds = [...new Set(preview.items.map((item) => item.productId))];
  const variantIds = preview.items
    .map((item) => item.variantId)
    .filter((id): id is string => Boolean(id));

  const currentProducts =
    productIds.length === 0
      ? []
      : await db
          .select()
          .from(products)
          .where(and(eq(products.storeId, storeId), inArray(products.id, productIds)));
  const currentVariants =
    variantIds.length === 0
      ? []
      : await db
          .select()
          .from(variants)
          .where(and(eq(variants.storeId, storeId), inArray(variants.id, variantIds)));

  if (original.type === "discount" || preview.discount) {
    const active = await db
      .select()
      .from(discounts)
      .where(
        and(
          eq(discounts.storeId, storeId),
          inArray(discounts.productId, productIds),
          isNull(discounts.cancelledAt),
        ),
      );
    for (const productId of preview.discount?.productIds ?? productIds) {
      const match = active.find(
        (row) =>
          row.productId === productId &&
          row.percent === preview.discount?.percent &&
          row.startsAt.toISOString() === preview.discount?.startsAt &&
          row.endsAt.toISOString() === preview.discount?.endsAt,
      );
      if (!match) {
        return "The discount is no longer the one this change applied.";
      }
    }
    return null;
  }

  for (const item of preview.items) {
    const product = currentProducts.find((row) => row.id === item.productId);
    if (!product) {
      return `${item.productName} is no longer in this store.`;
    }
    if (item.newStatus && product.status !== item.newStatus) {
      return `${item.productName} is now ${product.status}, not ${item.newStatus}.`;
    }
    if (
      item.newDescription !== undefined &&
      product.description !== item.newDescription
    ) {
      return `${item.productName} has a different description now.`;
    }
    if (item.variantId) {
      const variant = currentVariants.find((row) => row.id === item.variantId);
      if (!variant) {
        return `${item.productName} is missing a variant from the original change.`;
      }
      if (item.newPriceMinor !== undefined && variant.priceMinor !== item.newPriceMinor) {
        return `${item.productName} ${item.variantTitle ?? ""} now has a different price.`.trim();
      }
      if (item.newStock !== undefined && variant.stock !== item.newStock) {
        return `${item.productName} ${item.variantTitle ?? ""} now has stock ${variant.stock}, not ${item.newStock}.`.trim();
      }
    }
  }
  return null;
}

function reverseItems(
  original: ProposalRecord,
  currentProducts: Array<{ id: string; version: number; status: "draft" | "active" | "archived"; description: string }>,
  currentVariants: Array<{ id: string; version: number; priceMinor: number; stock: number }>,
): ProposalItem[] {
  return original.preview.items.map((item) => {
    const product = currentProducts.find((row) => row.id === item.productId);
    const variant = item.variantId
      ? currentVariants.find((row) => row.id === item.variantId)
      : undefined;
    return {
      ...item,
      productVersion: product?.version ?? item.productVersion,
      variantVersion: variant?.version ?? item.variantVersion,
      oldPriceMinor: item.newPriceMinor,
      newPriceMinor: item.oldPriceMinor,
      oldSalePriceMinor: item.newSalePriceMinor,
      newSalePriceMinor: item.oldSalePriceMinor,
      oldStock: item.newStock,
      newStock: item.oldStock,
      oldStatus: item.newStatus,
      newStatus: item.oldStatus,
      oldDescription: item.newDescription,
      newDescription: item.oldDescription,
    };
  });
}

export async function canUndoProposal(
  db: Database,
  storeId: string,
  proposalId: string,
): Promise<boolean> {
  const original = await getProposalForStore(db, storeId, proposalId);
  if (!original || original.status !== "applied" || original.type === "undo") {
    return false;
  }
  return (await currentMatchesAfter(db, storeId, original)) === null;
}

export async function createUndoProposal(
  db: Database,
  store: AssistantStore,
  proposalId: string,
  conversationId?: string | null,
  now = new Date(),
): Promise<ProposalRecord> {
  const original = await getProposalForStore(db, store.id, proposalId);
  if (!original || original.status !== "applied") {
    throw new ProposalError("Only an applied change from this store can be undone.");
  }
  if (original.type === "undo") {
    throw new ProposalError("An undo cannot be undone from here. Prepare a new change instead.");
  }

  const mismatch = await currentMatchesAfter(db, store.id, original);
  if (mismatch) {
    throw new ProposalError(`Undo refused. ${mismatch}`);
  }

  const productIds = [...new Set(original.preview.items.map((item) => item.productId))];
  const variantIds = original.preview.items
    .map((item) => item.variantId)
    .filter((id): id is string => Boolean(id));
  const currentProducts = await db
    .select()
    .from(products)
    .where(and(eq(products.storeId, store.id), inArray(products.id, productIds)));
  const currentVariants =
    variantIds.length === 0
      ? []
      : await db
          .select()
          .from(variants)
          .where(and(eq(variants.storeId, store.id), inArray(variants.id, variantIds)));

  const items = reverseItems(original, currentProducts, currentVariants);
  const undoAction =
    original.type === "discount"
      ? "cancel-discount"
      : original.type === "price"
        ? "restore-prices"
        : original.type === "stock"
          ? "restore-stock"
          : original.type === "status"
            ? "restore-status"
            : "restore-description";

  const preview: ProposalPreview = {
    title: `Undo: ${original.preview.title}`,
    timezone: store.timezone,
    currency: store.currency,
    startsAt: original.preview.startsAt,
    endsAt: original.preview.endsAt,
    items,
    itemCount: original.preview.itemCount,
    changeCount: original.preview.changeCount,
    undoAction,
    reversesProposalId: original.id,
  };

  return savePendingProposal(db, {
    storeId: store.id,
    conversationId,
    type: "undo",
    input: { proposalId: original.id },
    preview,
    reversesProposalId: original.id,
    now,
  });
}
