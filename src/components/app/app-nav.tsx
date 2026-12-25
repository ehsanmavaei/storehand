"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";

const links = [
  { href: "/app/products", label: "Products" },
  { href: "/app/orders", label: "Orders" },
];

export function AppNav({ storeName }: { storeName: string }) {
  const pathname = usePathname();

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-border bg-surface md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="border-b border-border px-5 py-5">
          <Link href="/" className="text-sm font-medium text-primary">
            StoreHand
          </Link>
          <p className="mt-2 text-base font-semibold text-foreground">{storeName}</p>
          <p className="text-sm text-secondary-text">Sample store</p>
          <div className="mt-4">
            <ThemeToggle />
          </div>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 p-3">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-11 items-center rounded-[10px] px-3 text-base ${
                  active
                    ? "bg-accent font-medium text-foreground"
                    : "text-secondary-text hover:bg-muted hover:text-foreground"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface md:hidden"
      >
        <div className="grid grid-cols-2">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-14 min-h-11 items-center justify-center text-base ${
                  active ? "font-semibold text-primary" : "text-secondary-text"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
