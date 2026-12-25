import { and, desc, eq, lte } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { activity, proposals } from "@/server/db/schema";
import {
  PROPOSAL_TTL_MS,
  type ProposalPreview,
  type ProposalRecord,
  type ProposalStatus,
  type ProposalType,
} from "./types";

function asPreview(value: unknown): ProposalPreview {
  return value as ProposalPreview;
}

function toRecord(row: typeof proposals.$inferSelect): ProposalRecord {
  return {
    id: row.id,
    storeId: row.storeId,
    conversationId: row.conversationId,
    type: row.type,
    input: row.input,
    preview: asPreview(row.preview),
    status: row.status,
    expiresAt: row.expiresAt,
    decidedAt: row.decidedAt,
    appliedAt: row.appliedAt,
    error: row.error,
    reversesProposalId: row.reversesProposalId,
    createdAt: row.createdAt,
  };
}

export async function savePendingProposal(
  db: Database,
  options: {
    storeId: string;
    conversationId?: string | null;
    type: ProposalType;
    input: unknown;
    preview: ProposalPreview;
    reversesProposalId?: string | null;
    now?: Date;
  },
): Promise<ProposalRecord> {
  const now = options.now ?? new Date();
  const [row] = await db
    .insert(proposals)
    .values({
      storeId: options.storeId,
      conversationId: options.conversationId ?? null,
      type: options.type,
      input: options.input,
      preview: options.preview,
      status: "pending",
      expiresAt: new Date(now.getTime() + PROPOSAL_TTL_MS),
      reversesProposalId: options.reversesProposalId ?? null,
    })
    .returning();

  if (!row) {
    throw new Error("Could not save the proposal.");
  }
  return toRecord(row);
}

export async function expireOldProposals(
  db: Database,
  storeId: string,
  now = new Date(),
): Promise<void> {
  await db
    .update(proposals)
    .set({ status: "expired", decidedAt: now, updatedAt: now })
    .where(
      and(
        eq(proposals.storeId, storeId),
        eq(proposals.status, "pending"),
        lte(proposals.expiresAt, now),
      ),
    );
}

export async function getProposalForStore(
  db: Database,
  storeId: string,
  proposalId: string,
): Promise<ProposalRecord | null> {
  const [row] = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.id, proposalId), eq(proposals.storeId, storeId)))
    .limit(1);
  return row ? toRecord(row) : null;
}

export async function listProposalsForStore(
  db: Database,
  storeId: string,
): Promise<ProposalRecord[]> {
  const rows = await db
    .select()
    .from(proposals)
    .where(eq(proposals.storeId, storeId))
    .orderBy(desc(proposals.createdAt));
  return rows.map(toRecord);
}

export async function listPendingProposals(
  db: Database,
  storeId: string,
): Promise<ProposalRecord[]> {
  const rows = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.storeId, storeId), eq(proposals.status, "pending")))
    .orderBy(desc(proposals.createdAt));
  return rows.map(toRecord);
}

export async function listActivityForStore(db: Database, storeId: string) {
  return db
    .select()
    .from(activity)
    .where(eq(activity.storeId, storeId))
    .orderBy(desc(activity.createdAt));
}

export function publicProposal(record: ProposalRecord) {
  return {
    id: record.id,
    type: record.type,
    status: record.status as ProposalStatus,
    preview: record.preview,
    expiresAt: record.expiresAt.toISOString(),
    appliedAt: record.appliedAt?.toISOString() ?? null,
    error: record.error,
    reversesProposalId: record.reversesProposalId,
  };
}
