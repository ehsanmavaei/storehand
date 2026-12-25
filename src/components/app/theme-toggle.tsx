"use client";

import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  function toggleTheme() {
    const next = document.documentElement.classList.contains("dark")
      ? "light"
      : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("storehand-theme", next);
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 min-h-11 px-3"
      onClick={toggleTheme}
      aria-label="Switch colour theme"
    >
      <span className="dark:hidden">Dark theme</span>
      <span className="hidden dark:inline">Light theme</span>
    </Button>
  );
}
