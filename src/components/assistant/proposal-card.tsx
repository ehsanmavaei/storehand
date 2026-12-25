"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatInTimeZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { ProposalItem, ProposalPreview, ProposalStatus } from "@/server/proposals/types";

export type PublicProposal = {
  id: string;
  type: string;
  status: ProposalStatus;
  preview: ProposalPreview;
  expiresAt: string;
  appliedAt: string | null;
  error: string | null;
  reversesProposalId: string | null;
};

const STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Waiting for approval",
  applied: "Applied",
  rejected: "Rejected",
  expired: "Expired",
  stale: "Out of date",
  failed: "Failed",
};

function notifyChanged() {
  window.dispatchEvent(new Event("storehand:proposals-changed"));
}

function itemLabel(item: ProposalItem) {
  return item.variantTitle
    ? `${item.productName} · ${item.variantTitle}`
    : item.productName;
}

function PricePair({
  oldMinor,
  newMinor,
  currency,
}: {
  oldMinor?: number;
  newMinor?: number;
  currency: string;
}) {
  if (oldMinor === undefined || newMinor === undefined) {
    return null;
  }
  return (
    <p className="tabular-nums">
      <span className="text-secondary-text line-through">
        {formatMoney(oldMinor, currency)}
      </span>{" "}
      <span className="font-medium">{formatMoney(newMinor, currency)}</span>
    </p>
  );
}

export function ProposalCard({
  proposal: initial,
  compact = false,
}: {
  proposal: PublicProposal;
  compact?: boolean;
}) {
  const router = useRouter();
  const [proposal, setProposal] = useState(initial);
  const [fresh, setFresh] = useState<PublicProposal | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const response = await fetch(`/api/proposals/${proposal.id}`);
      if (!response.ok || cancelled) {
        return;
      }
      const data = (await response.json()) as { proposal?: PublicProposal };
      if (data.proposal && !cancelled) {
        setProposal(data.proposal);
      }
    }
    void refresh();
    const onChange = () => {
      void refresh();
    };
    window.addEventListener("storehand:proposals-changed", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("storehand:proposals-changed", onChange);
    };
  }, [proposal.id]);

  const preview = proposal.preview;
  const visibleItems = showAll ? preview.items : preview.items.slice(0, 5);
  const pending = proposal.status === "pending";

  async function decide(action: "approve" | "reject") {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/proposals/${proposal.id}/${action}`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        proposal?: PublicProposal;
        freshProposal?: PublicProposal | null;
        error?: string;
        appliedCount?: number;
      };
      if (data.proposal) {
        setProposal(data.proposal);
      }
      if (data.freshProposal) {
        setFresh(data.freshProposal);
      }
      if (!response.ok) {
        setMessage(data.error ?? "The change was not applied.");
      }
      notifyChanged();
      router.refresh();
    } catch {
      setMessage("The request failed. Nothing was changed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/proposals/${proposal.id}/undo`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        proposal?: PublicProposal;
        error?: string;
      };
      if (!response.ok || !data.proposal) {
        setMessage(data.error ?? "Undo was refused.");
        return;
      }
      setFresh(data.proposal);
      notifyChanged();
    } catch {
      setMessage("Undo could not be prepared. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold">{preview.title}</h3>
        <p className="text-sm text-secondary-text">{STATUS_LABEL[proposal.status]}</p>
      </div>

      {preview.startsAt && preview.endsAt ? (
        <p className="mt-2 text-sm text-secondary-text">
          Starts {formatInTimeZone(new Date(preview.startsAt), preview.timezone)}{" "}
          {preview.timezone}. Ends{" "}
          {formatInTimeZone(new Date(new Date(preview.endsAt).getTime() - 1000), preview.timezone)}{" "}
          {preview.timezone}.
        </p>
      ) : null}

      {preview.warning ? (
        <p className="mt-3 rounded-[10px] border border-warning/40 bg-muted px-3 py-2 text-sm text-warning">
          {preview.warning}
        </p>
      ) : null}

      <ul className="mt-3 space-y-2">
        {visibleItems.map((item, index) => (
          <li
            key={`${item.productId}-${item.variantId ?? index}`}
            className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
          >
            <span>{itemLabel(item)}</span>
            {item.oldSalePriceMinor !== undefined &&
            item.newSalePriceMinor !== undefined ? (
              <PricePair
                oldMinor={item.oldSalePriceMinor}
                newMinor={item.newSalePriceMinor}
                currency={preview.currency}
              />
            ) : item.oldPriceMinor !== undefined &&
              item.newPriceMinor !== undefined ? (
              <PricePair
                oldMinor={item.oldPriceMinor}
                newMinor={item.newPriceMinor}
                currency={preview.currency}
              />
            ) : item.oldStock !== undefined && item.newStock !== undefined ? (
              <span className="tabular-nums">
                Stock {item.oldStock} → {item.newStock}
              </span>
            ) : item.oldStatus && item.newStatus ? (
              <span>
                {item.oldStatus} → {item.newStatus}
              </span>
            ) : item.newDescription ? (
              <span className="max-w-full text-secondary-text">
                {item.newDescription}
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {preview.items.length > 5 ? (
        <button
          type="button"
          className="mt-2 min-h-11 text-sm font-medium text-primary"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer" : "Show all"}
        </button>
      ) : null}

      {pending ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-11 px-4"
            disabled={busy}
            onClick={() => void decide("reject")}
          >
            Reject
          </Button>
          <Button
            type="button"
            className="h-11 min-h-11 px-4"
            disabled={busy}
            onClick={() => void decide("approve")}
          >
            Approve {preview.changeCount}{" "}
            {preview.changeCount === 1 ? "change" : "changes"}
          </Button>
        </div>
      ) : null}

      {proposal.status === "applied" ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm font-medium">
            Applied to {preview.itemCount} product
            {preview.itemCount === 1 ? "" : "s"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/app/activity"
              className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
            >
              View
            </Link>
            <Button
              type="button"
              variant="outline"
              className="h-11 min-h-11 px-4"
              disabled={busy}
              onClick={() => void undo()}
            >
              Undo
            </Button>
          </div>
        </div>
      ) : null}

      {proposal.status !== "pending" && proposal.status !== "applied" ? (
        <p className="mt-3 text-sm text-secondary-text">
          {proposal.error ??
            (proposal.status === "stale"
              ? "The store changed after this preview. Nothing was changed."
              : proposal.status === "expired"
                ? "This proposal expired. Ask for a fresh preview."
                : proposal.status === "failed"
                  ? "The change could not be applied. Nothing was changed."
                  : "This proposal was rejected. Nothing was changed.")}
        </p>
      ) : null}

      {message ? <p className="mt-3 text-sm text-danger">{message}</p> : null}

      {fresh ? (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">Fresh preview</p>
          <ProposalCard proposal={fresh} compact={compact} />
        </div>
      ) : null}

      {!compact && pending ? (
        <p className="mt-3 text-sm text-secondary-text">
          Nothing changes until you press Approve.
        </p>
      ) : null}
    </article>
  );
}
