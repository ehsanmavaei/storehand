"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProposalCard, type PublicProposal } from "@/components/assistant/proposal-card";

export function ActivityUndo({
  proposalId,
  allowed,
}: {
  proposalId: string;
  allowed: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<PublicProposal | null>(null);

  if (!allowed) {
    return (
      <p className="text-sm text-secondary-text">
        Undo is not available because the store no longer matches this change.
      </p>
    );
  }

  async function prepareUndo() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/proposals/${proposalId}/undo`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        proposal?: PublicProposal;
        error?: string;
      };
      if (!response.ok || !data.proposal) {
        setError(data.error ?? "Undo was refused.");
        return;
      }
      setProposal(data.proposal);
      window.dispatchEvent(new Event("storehand:proposals-changed"));
    } catch {
      setError("Undo could not be prepared. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {!proposal ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 min-h-11 px-4"
          disabled={busy}
          onClick={() => void prepareUndo()}
        >
          Undo
        </Button>
      ) : (
        <ProposalCard proposal={proposal} />
      )}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
