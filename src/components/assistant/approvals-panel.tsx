export function ApprovalsPanel() {
  return (
    <aside className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
      <h2 className="text-base font-semibold">Pending approvals</h2>
      <p className="mt-2 text-sm text-secondary-text">
        No changes are waiting. When the assistant can prepare a change, it will
        appear here for you to approve.
      </p>
    </aside>
  );
}
