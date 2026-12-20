"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MagnifyingGlass } from "@phosphor-icons/react";

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();

  function onSearchClick() {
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
      <div style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "14px var(--space-6)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)", flexWrap: "wrap" }}>
        <Link href="/" style={{ color: "var(--color-text)", textDecoration: "none", fontSize: "var(--text-md)", fontWeight: "var(--weight-regular)", letterSpacing: "var(--tracking-tight)" }}>
          Proofmark
        </Link>
        <nav aria-label="Primary" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={onSearchClick} aria-label="Search" title="Search" style={{ paddingInline: 10 }}>
            <MagnifyingGlass size={20} aria-hidden="true" />
          </button>
          <Link href="/docs" className="btn btn-ghost">Docs</Link>
          <Link href="/how" className="btn btn-ghost">How we verify</Link>
          <Link href="/demo" className="btn btn-primary">Try the demo</Link>
        </nav>
      </div>
    </header>
  );
}
