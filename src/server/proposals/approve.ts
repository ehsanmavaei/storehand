import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  activity,
  discounts,
  products,
  proposals,
  variants,
} from "@/server/db/schema";
import {
  ProposalError,
  ProposalNotFoundError,
  type ProposalPreview,
  type ProposalRecord,
} from "./types";
import { getProposalForStore } from "./store";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

function previewOf(value: unknown): ProposalPreview {
  return value as ProposalPreview;
}

async function lockProposal(tx: Tx, storeId: string, proposalId: string) {
  const [row] = await tx
    .select()
    .from(proposals)
    .where(and(eq(proposals.id, proposalId), eq(proposals.storeId, storeId)))
    .for("update")
    .limit(1);
  return row ?? null;
}

async function appliedResult(db: Database, storeId: string, proposalId: string) {
  const proposal = await getProposalForStore(db, storeId, proposalId);
  if (!proposal) {
    throw new ProposalNotFoundError();
  }
  const [record] = await db
    .select()
    .from(activity)
    .where(and(eq(activity.storeId, storeId), eq(activity.proposalId, proposalId)))
    .limit(1);
  return { proposal, activity: record ?? null };
}

async function versionsMatch(
  tx: Tx,
  storeId: string,
  preview: ProposalPreview,
): Promise<boolean> {
  const productIds = [...new Set(preview.items.map((item) => item.productId))];
  const variantIds = preview.items
    .map((item) => item.variantId)
    .filter((id): id is string => Boolean(id));

  const lockedProducts =
    productIds.length === 0
      ? []
      : await tx
          .select()
          .from(products)
          .where(and(eq(products.storeId, storeId), inArray(products.id, productIds)))
          .for("update");

  const lockedVariants =
    variantIds.length === 0
      ? []
      : await tx
          .select()
          .from(variants)
          .where(and(eq(variants.storeId, storeId), inArray(variants.id, variantIds)))
          .for("update");

  for (const item of preview.items) {
    const product = lockedProducts.find((row) => row.id === item.productId);
    if (!product || product.version !== item.productVersion) {
      return false;
    }
    if (item.variantId) {
      const variant = lockedVariants.find((row) => row.id === item.variantId);
      if (!variant || variant.version !== item.variantVersion) {
        return false;
      }
    }
  }
  return true;
}

async function overlappingDiscount(
  tx: Tx,
  storeId: string,
  productId: string,
  startsAt: Date,
  endsAt: Date,
) {
  const rows = await tx
    .select()
    .from(discounts)
    .where(
      and(
        eq(discounts.storeId, storeId),
        eq(discounts.productId, productId),
        isNull(discounts.cancelledAt),
      ),
    )
    .for("update");
  return rows.some((row) => row.startsAt < endsAt && row.endsAt > startsAt);
}

async function applyPreview(
  tx: Tx,
  storeId: string,
  proposalId: string,
  type: string,
  preview: ProposalPreview,
  now: Date,
) {
  if (type === "discount") {
    if (!preview.discount) {
      throw new ProposalError("The discount preview is incomplete.");
    }
    const startsAt = new Date(preview.discount.startsAt);
    const endsAt = new Date(preview.discount.endsAt);
    for (const productId of preview.discount.productIds) {
      if (await overlappingDiscount(tx, storeId, productId, startsAt, endsAt)) {
        throw new Error(
          "A product already has an overlapping discount. Nothing was changed.",
        );
      }
      await tx.insert(discounts).values({
        storeId,
        productId,
        percent: preview.discount.percent,
        startsAt,
        endsAt,
        proposalId,
      });
      await tx
        .update(products)
        .set({
          version: sql`${products.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(products.storeId, storeId), eq(products.id, productId)));
    }
    return;
  }

  if (type === "undo" && preview.undoAction === "cancel-discount") {
    const productIds = [...new Set(preview.items.map((item) => item.productId))];
    const originalProposalId = preview.reversesProposalId;
    for (const productId of productIds) {
      await tx
        .update(discounts)
        .set({ cancelledAt: now, updatedAt: now })
        .where(
          and(
            eq(discounts.storeId, storeId),
            eq(discounts.productId, productId),
            originalProposalId
              ? eq(discounts.proposalId, originalProposalId)
              : undefined,
            isNull(discounts.cancelledAt),
          ),
        );
      await tx
        .update(products)
        .set({ version: sql`${products.version} + 1`, updatedAt: now })
        .where(and(eq(products.storeId, storeId), eq(products.id, productId)));
    }
    return;
  }

  for (const item of preview.items) {
    if (item.variantId && item.newPriceMinor !== undefined && item.newPriceMinor !== item.oldPriceMinor) {
      const updated = await tx
        .update(variants)
        .set({
          priceMinor: item.newPriceMinor,
          version: sql`${variants.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(variants.storeId, storeId), eq(variants.id, item.variantId)))
        .returning({ id: variants.id });
      if (updated.length !== 1) {
        throw new Error("A price change could not be applied.");
      }
    }
    if (item.variantId && item.newStock !== undefined) {
      const updated = await tx
        .update(variants)
        .set({
          stock: item.newStock,
          version: sql`${variants.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(variants.storeId, storeId), eq(variants.id, item.variantId)))
        .returning({ id: variants.id });
      if (updated.length !== 1) {
        throw new Error("A stock change could not be applied.");
      }
    }
    if (item.newStatus) {
      const updated = await tx
        .update(products)
        .set({
          status: item.newStatus,
          version: sql`${products.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(products.storeId, storeId), eq(products.id, item.productId)))
        .returning({ id: products.id });
      if (updated.length !== 1) {
        throw new Error("A status change could not be applied.");
      }
    }
    if (item.newDescription !== undefined) {
      const updated = await tx
        .update(products)
        .set({
          description: item.newDescription,
          version: sql`${products.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(products.storeId, storeId), eq(products.id, item.productId)))
        .returning({ id: products.id });
      if (updated.length !== 1) {
        throw new Error("A description change could not be applied.");
      }
    }
  }
}

export async function approveProposal(
  db: Database,
  storeId: string,
  proposalId: string,
  now = new Date(),
): Promise<{ proposal: ProposalRecord; activity: typeof activity.$inferSelect | null }> {
  try {
    return await db.transaction(async (tx) => {
      const locked = await lockProposal(tx, storeId, proposalId);
      if (!locked) {
        throw new ProposalNotFoundError();
      }
      if (locked.status === "applied") {
        return appliedResult(tx as unknown as Database, storeId, proposalId);
      }
      if (locked.status !== "pending") {
        throw new ProposalError("This proposal is no longer waiting for approval.");
      }
      if (locked.expiresAt <= now) {
        await tx
          .update(proposals)
          .set({ status: "expired", decidedAt: now, updatedAt: now })
          .where(eq(proposals.id, locked.id));
        const expired = await getProposalForStore(
          tx as unknown as Database,
          storeId,
          proposalId,
        );
        if (!expired) {
          throw new ProposalNotFoundError();
        }
        return { proposal: expired, activity: null };
      }

      const preview = previewOf(locked.preview);
      const matches = await versionsMatch(tx, storeId, preview);
      if (!matches) {
        await tx
          .update(proposals)
          .set({
            status: "stale",
            decidedAt: now,
            error: "The store changed after this preview was made.",
            updatedAt: now,
          })
          .where(eq(proposals.id, locked.id));
        return {
          proposal: {
            ...(await getProposalForStore(tx as unknown as Database, storeId, proposalId))!,
          },
          activity: null,
        };
      }

      const before = preview.items;
      await applyPreview(tx, storeId, locked.id, locked.type, preview, now);

      const [activityRow] = await tx
        .insert(activity)
        .values({
          storeId,
          proposalId: locked.id,
          action: locked.type,
          summary: preview.title,
          before,
          after: preview.items.map((item) => ({
            ...item,
            priceMinor: item.newPriceMinor,
            stock: item.newStock,
            status: item.newStatus,
            description: item.newDescription,
          })),
        })
        .returning();

      await tx
        .update(proposals)
        .set({
          status: "applied",
          decidedAt: now,
          appliedAt: now,
          updatedAt: now,
        })
        .where(eq(proposals.id, locked.id));

      const proposal = await getProposalForStore(
        tx as unknown as Database,
        storeId,
        proposalId,
      );
      if (!proposal) {
        throw new ProposalNotFoundError();
      }
      return { proposal, activity: activityRow ?? null };
    });
  } catch (error) {
    if (error instanceof ProposalNotFoundError || error instanceof ProposalError) {
      throw error;
    }
    await db
      .update(proposals)
      .set({
        status: "failed",
        error: "The change could not be applied. Nothing was changed.",
        decidedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(proposals.id, proposalId),
          eq(proposals.storeId, storeId),
          eq(proposals.status, "pending"),
        ),
      );
    throw new ProposalError("The change could not be applied. Nothing was changed.");
  }
}

export async function rejectProposal(
  db: Database,
  storeId: string,
  proposalId: string,
  now = new Date(),
): Promise<ProposalRecord> {
  return db.transaction(async (tx) => {
    const locked = await lockProposal(tx, storeId, proposalId);
    if (!locked) {
      throw new ProposalNotFoundError();
    }
    if (locked.status === "rejected") {
      const existing = await getProposalForStore(
        tx as unknown as Database,
        storeId,
        proposalId,
      );
      if (!existing) {
        throw new ProposalNotFoundError();
      }
      return existing;
    }
    if (locked.status !== "pending") {
      throw new ProposalError("This proposal is no longer waiting for approval.");
    }
    await tx
      .update(proposals)
      .set({ status: "rejected", decidedAt: now, updatedAt: now })
      .where(eq(proposals.id, locked.id));
    const proposal = await getProposalForStore(
      tx as unknown as Database,
      storeId,
      proposalId,
    );
    if (!proposal) {
      throw new ProposalNotFoundError();
    }
    return proposal;
  });
}
