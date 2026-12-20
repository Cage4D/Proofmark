"use client";

import { useEffect } from "react";
import { useFocusSearch } from "@/lib/useFocusSearch";

/** "/" focuses search from anywhere, except while typing or while a dialog is open. */
export function KeyboardShortcuts() {
  const focusSearch = useFocusSearch();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      focusSearch();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusSearch]);

  return null;
}
