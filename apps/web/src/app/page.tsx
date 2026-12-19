import Link from "next/link";

export default function Home() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase" }}>Proofmark</p>
      <h1 style={{ marginTop: "var(--space-4)", fontSize: "var(--text-3xl)", lineHeight: 1.1, letterSpacing: "-0.02em", fontWeight: "var(--weight-medium)" }}>
        Know what you're signing.
      </h1>
      <p style={{ marginTop: "var(--space-5)", color: "var(--color-text-muted)", fontSize: "var(--text-md)", maxWidth: "40rem" }}>
        Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.
      </p>
      <div style={{ marginTop: "var(--space-7)", display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
        <Link className="btn btn-primary" href="/design-lab">Open design lab</Link>
      </div>
    </main>
  );
}
