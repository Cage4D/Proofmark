export default function DemoPage() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ display: "grid", gap: "var(--space-4)", maxWidth: 900 }}>
        <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>
          Orbit Vault
        </p>
        <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Try the before-you-sign check</h1>
        <p style={{ color: "var(--color-text-muted)", margin: 0, maxWidth: "42rem" }}>
          Orbit Vault is a demo app on Stellar testnet. Proofmark checks every transaction before you sign it.
        </p>
        <div className="card" style={{ padding: "var(--space-6)" }}>
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
            The demo account setup and Guard flow will appear here in the next phase.
          </p>
        </div>
      </div>
    </main>
  );
}
