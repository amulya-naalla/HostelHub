"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  // Default to dark mode unless the user explicitly saved "light"
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem("hh-theme");
    const isDark = saved !== "light";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("hh-theme", next ? "dark" : "light");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg border border-border-strong bg-transparent px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber",
        className
      )}
    >
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
