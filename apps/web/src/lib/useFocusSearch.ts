"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

export const SEARCH_INPUT_ID = "site-search";

/** Focuses the search box on this page, or opens the search page (which focuses its own box). */
export function useFocusSearch() {
  const router = useRouter();
  return useCallback(() => {
    const input = document.getElementById(SEARCH_INPUT_ID);
    if (!input) {
      router.push("/search");
      return;
    }
    input.focus();
    input.scrollIntoView({ block: "center" });
  }, [router]);
}
