"use client";

import { useEffect, useState } from "react";
import { ProposalCard, type PublicProposal } from "./proposal-card";

export function ApprovalsPanel() {
  const [pending, setPending] = useState<PublicProposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/proposals");
        if (!response.ok) {
          throw new Error("Could not load pending approvals.");
        }
        const data = (await response.json()) as { pending?: PublicProposal[] };
        if (!cancelled) {
          setPending(data.pending ?? []);
          setError(null);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setError("Pending approvals could not be loaded. Refresh the page.");
          setLoaded(true);
        }
      }
    }

    void load();
    const onChange = () => {
      void load();
    };
    window.addEventListener("storehand:proposals-changed", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("storehand:proposals-changed", onChange);
    };
  }, []);

  return (
    <aside className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
      <h2 className="text-base font-semibold">Pending approvals</h2>
      {!loaded ? (
        <p className="mt-2 text-sm text-secondary-text">Loading pending changes…</p>
      ) : error ? (
        <p className="mt-2 text-sm text-danger">{error}</p>
      ) : pending.length === 0 ? (
        <p className="mt-2 text-sm text-secondary-text">
          No changes are waiting. When the assistant prepares a change, it will
          appear here for you to approve.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {pending.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} compact />
          ))}
        </div>
      )}
    </aside>
  );
}
