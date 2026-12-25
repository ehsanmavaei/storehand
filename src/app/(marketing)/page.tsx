export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium text-primary">StoreHand</p>
      <h1 className="text-4xl font-semibold tracking-tight text-foreground">
        Run your store by asking.
      </h1>
      <p className="max-w-xl text-base text-secondary-text">
        Ask about stock, sales and orders in plain English. StoreHand shows the
        real numbers, then waits for you to approve any change.
      </p>
      <div className="rounded-[10px] border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
        <p className="text-sm text-secondary-text">
          The foundation is in place. The demo, accounts and assistant arrive in
          later phases.
        </p>
      </div>
    </main>
  );
}
