import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-base text-secondary-text">
        That page or store record is not available. Go back to the store or the
        home page.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/app/products"
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Back to products
        </Link>
        <Link
          href="/"
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
