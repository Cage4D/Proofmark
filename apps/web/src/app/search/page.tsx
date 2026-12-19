import { SearchBox } from "@/components/SearchBox";

export default function SearchPage() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-5)" }}>
        <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Search</h1>
        <p style={{ color: "var(--color-text-muted)", margin: 0 }}>
          Look up a Registry name, contract ID, or code fingerprint.
        </p>
        <SearchBox id="site-search" />
        <div className="card" style={{ padding: "var(--space-6)" }}>
          <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>
            Enter a query to look up a contract.
          </p>
        </div>
      </div>
    </main>
  );
}
