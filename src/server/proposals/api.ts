import { z } from "zod";
import type { Database } from "@/server/db/client";
import type { CurrentStore } from "@/server/db/current-store";
import { approveProposal, rejectProposal } from "./approve";
import { createFreshPreview } from "./fresh";
import {
  expireOldProposals,
  getProposalForStore,
  listActivityForStore,
  listProposalsForStore,
  publicProposal,
} from "./store";
import { ProposalError, ProposalNotFoundError } from "./types";
import { createUndoProposal } from "./undo";

const proposalIdSchema = z.string().uuid();

function json(body: unknown, status: number) {
  return { status, body };
}

export async function listProposalsApi(db: Database, store: CurrentStore) {
  await expireOldProposals(db, store.id);
  const rows = await listProposalsForStore(db, store.id);
  const pending = rows.filter((row) => row.status === "pending").map(publicProposal);
  const past = rows.filter((row) => row.status !== "pending").map(publicProposal);
  return json({ pending, past }, 200);
}

export async function getProposalApi(
  db: Database,
  store: CurrentStore,
  proposalId: string,
) {
  const parsed = proposalIdSchema.safeParse(proposalId);
  if (!parsed.success) {
    return json({ error: "Proposal not found." }, 404);
  }
  await expireOldProposals(db, store.id);
  const proposal = await getProposalForStore(db, store.id, parsed.data);
  if (!proposal) {
    return json({ error: "Proposal not found." }, 404);
  }
  return json({ proposal: publicProposal(proposal) }, 200);
}

export async function approveProposalApi(
  db: Database,
  store: CurrentStore,
  proposalId: string,
) {
  const parsed = proposalIdSchema.safeParse(proposalId);
  if (!parsed.success) {
    return json({ error: "Proposal not found." }, 404);
  }

  try {
    const result = await approveProposal(db, store.id, parsed.data);
    if (result.proposal.status === "stale") {
      let fresh = null;
      try {
        fresh = publicProposal(await createFreshPreview(db, store, result.proposal));
      } catch {
        fresh = null;
      }
      return json(
        {
          proposal: publicProposal(result.proposal),
          freshProposal: fresh,
          error: "The store changed after this preview was made. Nothing was changed.",
        },
        409,
      );
    }
    if (result.proposal.status === "expired") {
      return json(
        {
          proposal: publicProposal(result.proposal),
          error: "This proposal expired. Ask for a fresh preview.",
        },
        409,
      );
    }
    return json(
      {
        proposal: publicProposal(result.proposal),
        appliedCount: result.proposal.preview.itemCount,
      },
      200,
    );
  } catch (error) {
    if (error instanceof ProposalNotFoundError) {
      return json({ error: "Proposal not found." }, 404);
    }
    const latest = await getProposalForStore(db, store.id, parsed.data);
    if (error instanceof ProposalError) {
      return json(
        {
          error: error.message,
          proposal: latest ? publicProposal(latest) : undefined,
        },
        409,
      );
    }
    return json(
      {
        error: "The change could not be applied. Nothing was changed.",
        proposal: latest ? publicProposal(latest) : undefined,
      },
      409,
    );
  }
}

export async function rejectProposalApi(
  db: Database,
  store: CurrentStore,
  proposalId: string,
) {
  const parsed = proposalIdSchema.safeParse(proposalId);
  if (!parsed.success) {
    return json({ error: "Proposal not found." }, 404);
  }
  try {
    const proposal = await rejectProposal(db, store.id, parsed.data);
    return json({ proposal: publicProposal(proposal) }, 200);
  } catch (error) {
    if (error instanceof ProposalNotFoundError) {
      return json({ error: "Proposal not found." }, 404);
    }
    if (error instanceof ProposalError) {
      return json({ error: error.message }, 409);
    }
    throw error;
  }
}

export async function undoProposalApi(
  db: Database,
  store: CurrentStore,
  proposalId: string,
) {
  const parsed = proposalIdSchema.safeParse(proposalId);
  if (!parsed.success) {
    return json({ error: "Proposal not found." }, 404);
  }
  const original = await getProposalForStore(db, store.id, parsed.data);
  if (!original) {
    return json({ error: "Proposal not found." }, 404);
  }
  try {
    const proposal = await createUndoProposal(db, store, parsed.data);
    return json({ proposal: publicProposal(proposal) }, 200);
  } catch (error) {
    if (error instanceof ProposalError) {
      return json({ error: error.message }, 409);
    }
    throw error;
  }
}

export async function listActivityApi(db: Database, store: CurrentStore) {
  const rows = await listActivityForStore(db, store.id);
  return json(
    {
      items: rows.map((row) => ({
        id: row.id,
        proposalId: row.proposalId,
        action: row.action,
        summary: row.summary,
        before: row.before,
        after: row.after,
        createdAt: row.createdAt.toISOString(),
      })),
    },
    200,
  );
}
