import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How we verify · Proofmark",
  description: "What each Proofmark verification level means, and what it does not mean.",
};

const LEVELS = [
  {
    label: "Verified: rebuilt and matched",
    proves: "The contract's on-chain code was rebuilt from its published source and the result matched byte for byte.",
    limits: "It does not mean the code is safe, audited, or fit to use.",
  },
  {
    label: "Verified: built by GitHub",
    proves: "GitHub's signed build record (attestation) links this contract's code to a specific source repo and commit.",
    limits: "It shows where the code was built, not that the code is safe.",
  },
  {
    label: "Built into Stellar",
    proves: "The contract is a built-in Stellar contract (for example, the Stellar Asset Contract).",
    limits: "Built-in does not mean an app built on top of it is safe.",
  },
  {
    label: "Not verified",
    proves: "No build proof was found for this contract.",
    limits: "It may be legitimate, but Proofmark cannot confirm its source matches the code on chain.",
  },
  {
    label: "Does not match its source",
    proves: "The published source does not produce the code running on chain.",
    limits: "Do not treat the published source as the code you are signing.",
  },
];

export default function HowPage() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-8)" }}>
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>How we verify</p>
          <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>What a Proofmark check means</h1>
          <p style={{ color: "var(--color-text-muted)", margin: 0, maxWidth: "42rem" }}>
            Proofmark checks whether a contract&apos;s on-chain code matches its published source. A verified result is about code origin, not safety.
          </p>
        </div>

        <section style={{ display: "grid", gap: "var(--space-4)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>Verification levels</h2>
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            {LEVELS.map((l) => (
              <div key={l.label} className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "var(--space-2)" }}>
                <p style={{ margin: 0, fontSize: "var(--text-base)", color: "var(--color-text)" }}>{l.label}</p>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}><span style={{ color: "var(--color-text)" }}>What it shows:</span> {l.proves}</p>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}><span style={{ color: "var(--color-text)" }}>What it does not show:</span> {l.limits}</p>
              </div>
            ))}
          </div>
        </section>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>How the checks work</h2>
          <div className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "var(--space-3)", fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            <p style={{ margin: 0 }}><span style={{ color: "var(--color-text)" }}>Source rebuild (SEP-58).</span> We rebuild the contract from the published source using a known build setup, then compare the rebuilt WASM hash to the hash on chain.</p>
            <p style={{ margin: 0 }}><span style={{ color: "var(--color-text)" }}>GitHub build record (SEP-55).</span> We read the signed GitHub attestation that links the built WASM to a source repository and commit, and we check the GitHub signature.</p>
            <p style={{ margin: 0 }}><span style={{ color: "var(--color-text)" }}>Verifiers.</span> Proofmark runs its own rebuild checks (via <code className="mono">@colibri/build-verification</code>) and also reads Stellar Expert verification status when available.</p>
          </div>
        </section>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>Limits</h2>
          <div className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "var(--space-3)", fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            <p style={{ margin: 0 }}><span style={{ color: "var(--color-text)" }}>Verified is not audited.</span> A match means the source produced the on-chain code. It does not mean the code is safe.</p>
            <p style={{ margin: 0 }}><span style={{ color: "var(--color-text)" }}>Registry names.</span> Names that start with <code className="mono">unverified/</code> have not been reviewed by the Registry. The name is not a claim of ownership or safety.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
