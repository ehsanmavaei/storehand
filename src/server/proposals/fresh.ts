import type { Database } from "@/server/db/client";
import type { AssistantStore } from "@/server/ai/tools";
import {
  buildDescriptionPreview,
  buildDiscountPreview,
  buildPricePreview,
  buildStatusPreview,
  buildStockPreview,
} from "./preview";
import { savePendingProposal } from "./store";
import { createUndoProposal } from "./undo";
import { ProposalError, type ProposalRecord, type ProposalType } from "./types";

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") {
    return {};
  }
  return value as Record<string, unknown>;
}

export async function createFreshPreview(
  db: Database,
  store: AssistantStore,
  stale: ProposalRecord,
  now = new Date(),
): Promise<ProposalRecord> {
  const input = asRecord(stale.input);

  if (stale.type === "undo") {
    const proposalId = typeof input.proposalId === "string" ? input.proposalId : stale.reversesProposalId;
    if (!proposalId) {
      throw new ProposalError("This undo cannot be prepared again.");
    }
    return createUndoProposal(db, store, proposalId, stale.conversationId, now);
  }

  const preview =
    stale.type === "discount"
      ? await buildDiscountPreview(
          db,
          store,
          {
            percent: Number(input.percent),
            startDate: String(input.startDate ?? ""),
            endDate: String(input.endDate ?? ""),
            productIds: Array.isArray(input.productIds)
              ? (input.productIds as string[])
              : undefined,
            query: typeof input.query === "string" ? input.query : undefined,
            category: typeof input.category === "string" ? input.category : undefined,
          },
          now,
        )
      : stale.type === "price"
        ? await buildPricePreview(
            db,
            store,
            {
              newPriceMinor:
                typeof input.newPriceMinor === "number" ? input.newPriceMinor : undefined,
              percentChange:
                typeof input.percentChange === "number" ? input.percentChange : undefined,
              productIds: Array.isArray(input.productIds)
                ? (input.productIds as string[])
                : undefined,
              query: typeof input.query === "string" ? input.query : undefined,
              category: typeof input.category === "string" ? input.category : undefined,
            },
            now,
          )
        : stale.type === "stock"
          ? await buildStockPreview(db, store, {
              sku: typeof input.sku === "string" ? input.sku : undefined,
              setStock: typeof input.setStock === "number" ? input.setStock : undefined,
              adjustBy: typeof input.adjustBy === "number" ? input.adjustBy : undefined,
              productIds: Array.isArray(input.productIds)
                ? (input.productIds as string[])
                : undefined,
              query: typeof input.query === "string" ? input.query : undefined,
              category: typeof input.category === "string" ? input.category : undefined,
            })
          : stale.type === "status"
            ? await buildStatusPreview(db, store, {
                action:
                  input.action === "publish" ||
                  input.action === "unpublish" ||
                  input.action === "archive"
                    ? input.action
                    : "publish",
                productIds: Array.isArray(input.productIds)
                  ? (input.productIds as string[])
                  : undefined,
                query: typeof input.query === "string" ? input.query : undefined,
                category: typeof input.category === "string" ? input.category : undefined,
              })
            : await buildDescriptionPreview(db, store, {
                productId: typeof input.productId === "string" ? input.productId : undefined,
                query: typeof input.query === "string" ? input.query : undefined,
                description: String(input.description ?? ""),
              });

  return savePendingProposal(db, {
    storeId: store.id,
    conversationId: stale.conversationId,
    type: stale.type as ProposalType,
    input: stale.input,
    preview,
    now,
  });
}
