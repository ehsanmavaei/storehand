import { tool } from "ai";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import {
  buildDescriptionPreview,
  buildDiscountPreview,
  buildPricePreview,
  buildStatusPreview,
  buildStockPreview,
} from "@/server/proposals/preview";
import { publicProposal, savePendingProposal } from "@/server/proposals/store";
import { ProposalError } from "@/server/proposals/types";
import { createUndoProposal } from "@/server/proposals/undo";
import { createReadTools, type AssistantStore } from "./tools";

const productPick = {
  productIds: z.array(z.string().uuid()).max(100).optional(),
  query: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
};

function proposalResult(record: Awaited<ReturnType<typeof savePendingProposal>>) {
  return {
    kind: "proposal" as const,
    readyForApproval: true,
    message: "This change is ready for your approval.",
    proposal: publicProposal(record),
  };
}

function toolError(error: unknown) {
  const message =
    error instanceof ProposalError
      ? error.message
      : "The change could not be prepared. Try a clearer request.";
  return {
    kind: "proposalError" as const,
    message,
  };
}

export function createProposalTools(options: {
  db: Database;
  store: AssistantStore;
  conversationId?: string | null;
  now?: Date;
}) {
  const { db, store } = options;
  const now = options.now ?? new Date();

  return {
    proposeDiscount: tool({
      description:
        "Prepare a discount for matching products. Saves a pending preview only. Does not change the store.",
      inputSchema: z.object({
        percent: z.number().int().min(1).max(90),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        ...productPick,
      }),
      execute: async (input) => {
        try {
          const preview = await buildDiscountPreview(db, store, input, now);
          const record = await savePendingProposal(db, {
            storeId: store.id,
            conversationId: options.conversationId,
            type: "discount",
            input,
            preview,
            now,
          });
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
    proposePriceChange: tool({
      description:
        "Prepare a price change. Give a new price in minor units or a percent change. Saves a pending preview only.",
      inputSchema: z.object({
        newPriceMinor: z.number().int().nonnegative().optional(),
        percentChange: z.number().int().optional(),
        ...productPick,
      }),
      execute: async (input) => {
        try {
          const preview = await buildPricePreview(db, store, input, now);
          const record = await savePendingProposal(db, {
            storeId: store.id,
            conversationId: options.conversationId,
            type: "price",
            input,
            preview,
            now,
          });
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
    proposeStockChange: tool({
      description:
        "Prepare a stock change. Set stock or adjust it. If a product has several variants, include the SKU. Saves a pending preview only.",
      inputSchema: z.object({
        sku: z.string().trim().max(80).optional(),
        setStock: z.number().int().nonnegative().optional(),
        adjustBy: z.number().int().optional(),
        ...productPick,
      }),
      execute: async (input) => {
        try {
          const preview = await buildStockPreview(db, store, input);
          const record = await savePendingProposal(db, {
            storeId: store.id,
            conversationId: options.conversationId,
            type: "stock",
            input,
            preview,
            now,
          });
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
    proposeStatusChange: tool({
      description:
        "Prepare publish, unpublish or archive for matching products. Saves a pending preview only.",
      inputSchema: z.object({
        action: z.enum(["publish", "unpublish", "archive"]),
        ...productPick,
      }),
      execute: async (input) => {
        try {
          const preview = await buildStatusPreview(db, store, input);
          const record = await savePendingProposal(db, {
            storeId: store.id,
            conversationId: options.conversationId,
            type: "status",
            input,
            preview,
            now,
          });
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
    proposeDescription: tool({
      description:
        "Prepare a new product description. Use this for one product only. Saves a pending preview only.",
      inputSchema: z.object({
        productId: z.string().uuid().optional(),
        query: z.string().trim().max(120).optional(),
        description: z.string().trim().min(1).max(2000),
      }),
      execute: async (input) => {
        try {
          const preview = await buildDescriptionPreview(db, store, input);
          const record = await savePendingProposal(db, {
            storeId: store.id,
            conversationId: options.conversationId,
            type: "description",
            input,
            preview,
            now,
          });
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
    proposeUndo: tool({
      description:
        "Prepare an undo of one approved change. Allowed only if the store still matches that change. Saves a pending preview only.",
      inputSchema: z.object({
        proposalId: z.string().uuid(),
      }),
      execute: async ({ proposalId }) => {
        try {
          const record = await createUndoProposal(
            db,
            store,
            proposalId,
            options.conversationId,
            now,
          );
          return proposalResult(record);
        } catch (error) {
          return toolError(error);
        }
      },
    }),
  };
}

export function createAssistantTools(options: {
  db: Database;
  store: AssistantStore;
  conversationId?: string | null;
  now?: Date;
}) {
  return {
    ...createReadTools(options),
    ...createProposalTools(options),
  };
}
