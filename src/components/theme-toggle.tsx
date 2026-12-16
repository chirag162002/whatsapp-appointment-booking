"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

function toggle() {
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = root.classList.contains("dark") || (system && !root.classList.contains("light"));
  const next = dark ? "light" : "dark";
  root.classList.remove("light", "dark");
  root.classList.add(next);
  document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
}

export function ThemeToggle() {
  return (
    <Button type="button" variant="ghost" size="icon" onClick={toggle} aria-label="Switch light or dark theme">
      <Sun aria-hidden className="hidden dark:block" />
      <Moon aria-hidden className="dark:hidden" />
    </Button>
  );
}
