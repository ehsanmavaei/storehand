import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { ProposalCard } from "@/components/assistant/proposal-card";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";
import {
  expireOldProposals,
  listProposalsForStore,
  publicProposal,
} from "@/server/proposals/store";

async function ApprovalsContent() {
  const store = await getCurrentStore();
  const db = getDb();
  await expireOldProposals(db, store.id);
  const rows = await listProposalsForStore(db, store.id);
  const pending = rows.filter((row) => row.status === "pending");
  const past = rows.filter((row) => row.status !== "pending");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
        <p className="mt-1 text-base text-secondary-text">
          Check each preview here. The assistant never changes the store until
          you press Approve.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pending</h2>
        {pending.length === 0 ? (
          <EmptyState
            title="No changes are waiting"
            body="Ask the assistant to prepare a discount, price, stock, status or description change. It will appear here for you to check."
            actionHref="/app"
            actionLabel="Open the assistant"
          />
        ) : (
          pending.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={publicProposal(proposal)} />
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Past decisions</h2>
        {past.length === 0 ? (
          <p className="text-sm text-secondary-text">No past decisions yet.</p>
        ) : (
          past.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={publicProposal(proposal)} />
          ))
        )}
      </section>
    </div>
  );
}

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading approvals…" />}>
      <ApprovalsContent />
    </Suspense>
  );
}
