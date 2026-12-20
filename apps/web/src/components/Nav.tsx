"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MagnifyingGlass, List, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onSearchClick() {
    setOpen(false);
    if (pathname === "/") {
      const el = document.getElementById("site-search") as HTMLInputElement | null;
      el?.focus();
      el?.scrollIntoView({ block: "center" });
      return;
    }
    router.push("/?focus=search");
  }

  return (
    <header className="site-header">
      <div style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "14px var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
          <Link href="/" style={{ color: "var(--color-text)", textDecoration: "none", fontSize: "var(--text-md)", fontWeight: "var(--weight-regular)", letterSpacing: "var(--tracking-tight)" }}>
            Proofmark
          </Link>

          <nav aria-label="Primary" className="nav-desktop" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <button type="button" className="btn btn-ghost" onClick={onSearchClick} aria-label="Search" title="Search" style={{ paddingInline: 10 }}>
              <MagnifyingGlass size={20} aria-hidden="true" />
            </button>
            <Link href="/docs" className="btn btn-ghost">Docs</Link>
            <Link href="/how" className="btn btn-ghost">How we verify</Link>
            <Link href="/demo" className="btn btn-primary">Try the demo</Link>
          </nav>

          <button
            type="button"
            className="btn btn-ghost nav-mobile-toggle"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
            style={{ paddingInline: 10 }}
          >
            {open ? <X size={20} aria-hidden="true" /> : <List size={20} aria-hidden="true" />}
          </button>
        </div>

        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="nav-mobile" style={{ display: "grid", gap: "var(--space-2)", paddingTop: "var(--space-4)" }}>
            <button type="button" className="btn btn-ghost" onClick={onSearchClick} style={{ justifyContent: "flex-start" }}>
              <MagnifyingGlass size={18} aria-hidden="true" /> Search
            </button>
            <Link href="/docs" className="btn btn-ghost" style={{ justifyContent: "flex-start" }} onClick={() => setOpen(false)}>Docs</Link>
            <Link href="/how" className="btn btn-ghost" style={{ justifyContent: "flex-start" }} onClick={() => setOpen(false)}>How we verify</Link>
            <Link href="/demo" className="btn btn-primary" onClick={() => setOpen(false)}>Try the demo</Link>
          </nav>
        )}
      </div>
    </header>
  );
}
