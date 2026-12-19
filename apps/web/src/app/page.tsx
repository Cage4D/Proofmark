import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";
import { FocusSearchOnLoad } from "@/components/FocusSearchOnLoad";

export default function Home() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <FocusSearchOnLoad />
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-6)" }}>
        <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase" }}>
          Proofmark
        </p>
        <h1 style={{ fontSize: "var(--text-3xl)", lineHeight: 1.1, letterSpacing: "-0.02em", fontWeight: "var(--weight-medium)", margin: 0 }}>
          Know what you're signing.
        </h1>
        <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-md)", maxWidth: "42rem", margin: 0 }}>
          Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.
        </p>
        <SearchBox
          id="site-search"
          examples={[
            { label: "orbit-vault", q: "orbit-vault" },
            { label: "Orbit Vault (copycat)", q: "orbit-vault-copycat" },
            { label: "Blend pool factory (testnet)", q: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6" },
          ]}
        />
        <div>
          <Link className="btn btn-secondary" href="/demo">Try the before-you-sign check</Link>
        </div>
      </div>

      <section style={{ marginTop: "var(--space-10)", display: "grid", gap: "var(--space-4)" }}>
        <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Recent checks</h2>
        <div className="card" style={{ padding: "var(--space-6)" }}>
          <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>
            Recent checks will appear here once the API is connected.
          </p>
        </div>
      </section>
    </main>
  );
}
