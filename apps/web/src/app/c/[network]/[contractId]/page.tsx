type Props = { params: Promise<{ network: string; contractId: string }> };

export default async function ContractPage({ params }: Props) {
  const { network, contractId } = await params;
  const short = `${contractId.slice(0, 8)}…${contractId.slice(-6)}`;

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ display: "grid", gap: "var(--space-4)", maxWidth: 900 }}>
        <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>
          Contract · {network}
        </p>
        <h1 style={{ fontSize: "var(--text-2xl)", margin: 0, overflowWrap: "anywhere" }}>
          {short}
        </h1>
        <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)" }}>
          <p style={{ margin: 0, fontWeight: "var(--weight-medium)" }}>Checking this contract…</p>
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
            Contract details and verification checks will appear here once the API is connected.
          </p>
        </div>
      </div>
    </main>
  );
}
