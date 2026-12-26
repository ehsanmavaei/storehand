"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/server/auth/actions";
import { ThemeToggle } from "./theme-toggle";

const links = [
  { href: "/app", label: "Assistant" },
  { href: "/app/products", label: "Products" },
  { href: "/app/orders", label: "Orders" },
  { href: "/app/approvals", label: "Approvals" },
  { href: "/app/activity", label: "Activity" },
  { href: "/app/settings", label: "Settings" },
];

export function AppNav({
  storeName,
  isDemo,
  signedIn,
}: {
  storeName: string;
  isDemo: boolean;
  signedIn: boolean;
}) {
  const pathname = usePathname();

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-border bg-surface md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="border-b border-border px-5 py-5">
          <Link href="/" className="text-sm font-medium text-primary">
            StoreHand
          </Link>
          <p className="mt-2 text-base font-semibold text-foreground">{storeName}</p>
          {isDemo ? (
            <p className="mt-2 text-sm text-secondary-text">
              Demo store, your changes are private and deleted after 24 hours
            </p>
          ) : (
            <p className="text-sm text-secondary-text">Your store</p>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <ThemeToggle />
            {signedIn ? (
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="inline-flex h-11 min-h-11 items-center text-sm font-medium text-secondary-text hover:text-foreground"
                >
                  Sign out
                </button>
              </form>
            ) : (
              <Link
                href="/"
                className="inline-flex h-11 min-h-11 items-center text-sm font-medium text-secondary-text hover:text-foreground"
              >
                Leave demo
              </Link>
            )}
          </div>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 p-3">
          {links.map((link) => {
            const active =
              link.href === "/app"
                ? pathname === "/app"
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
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
        <div className="grid grid-cols-5">
          {links.filter((link) => link.href !== "/app/settings").map((link) => {
            const active =
              link.href === "/app"
                ? pathname === "/app"
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-14 min-h-11 items-center justify-center px-1 text-center text-xs ${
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
