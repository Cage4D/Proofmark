"use client";

import { useEffect } from "react";

export function FocusSearchOnLoad() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("focus") !== "search") return;
    const el = document.getElementById("site-search") as HTMLInputElement | null;
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: "center" });
  }, []);

  return null;
}
