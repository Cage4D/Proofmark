import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";

export default function NotFound() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-5)" }}>
        <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>404</p>
        <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>This page doesn't exist.</h1>
        <p style={{ color: "var(--color-text-muted)", margin: 0 }}>Search for a contract instead.</p>
        <SearchBox id="site-search" />
        <div>
          <Link className="btn btn-secondary" href="/">Go home</Link>
        </div>
      </div>
    </main>
  );
}
