"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("mt-theme", next);
    } catch {
      /* private mode: the choice just won't persist */
    }
  }
  return (
    <button type="button" onClick={toggle} className={`btn btn-icon ${className}`} aria-label="Switch between light and dark mode">
      <Sun size={18} className="hidden [[data-theme=dark]_&]:block" />
      <Moon size={18} className="block [[data-theme=dark]_&]:hidden" />
    </button>
  );
}
