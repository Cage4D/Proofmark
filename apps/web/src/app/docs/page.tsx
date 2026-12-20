import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Docs · Proofmark",
  description: "Add Proofmark checks and badges to your app or README.",
};

const ENDPOINTS = [
  ["GET", "/v1/health", "Health check"],
  ["GET", "/v1/lookup?q=&network=", "Look up a name, contract ID, or code fingerprint"],
  ["GET", "/v1/contracts/{network}/{id}", "Contract verdict, checks, and proof"],
  ["POST", "/v1/contracts/{network}/{id}/verify", "Queue a new check"],
  ["GET", "/v1/wasm/{network}/{hash}", "Code fingerprint verdict and contracts using it"],
  ["GET", "/v1/activity?limit=", "Recent checks"],
  ["POST", "/v1/guard/inspect", "Inspect an unsigned transaction"],
  ["POST", "/v1/guard/inspections/{id}/submitted", "Mark a guarded transaction as submitted"],
  ["GET", "/v1/demo/config", "Demo config"],
  ["POST", "/v1/demo/fund", "Fund a demo account"],
];

const GUARD_SNIPPET = `npm install @proofmark/guard

import { inspectTransaction } from "@proofmark/guard";

const result = await inspectTransaction(unsignedTxXdr, {
  network: "testnet",
  apiBase: "https://YOUR_API_BASE",
  sourceAccount: walletAddress,
});

if (result.decision === "BLOCK") {
  // stop: code does not match published source
} else {
  // show result.summary and result.contracts, then let the user decide
}`;

const BADGE_SNIPPET = `![Proofmark verification](https://YOUR_API_BASE/v1/badge/testnet/CONTRACT_ID.svg)`;

export default function DocsPage() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ maxWidth: 860, display: "grid", gap: "var(--space-8)" }}>
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>Docs</p>
          <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Add Proofmark to your app</h1>
          <p style={{ color: "var(--color-text-muted)", margin: 0, maxWidth: "42rem" }}>
            Check a transaction before signing, or show a verification badge in your README.
          </p>
        </div>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>Check a transaction before signing</h2>
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
            Use <code className="mono">@proofmark/guard</code> to inspect an unsigned transaction XDR before the user signs.
          </p>
          <pre className="card mono" style={{ margin: 0, padding: "var(--space-5)", overflowX: "auto", fontSize: "var(--text-sm)", lineHeight: 1.7, color: "var(--color-text)" }}>
            <code>{GUARD_SNIPPET}</code>
          </pre>
        </section>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>Add a badge to your README</h2>
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
            Replace the API base and contract ID with your values.
          </p>
          <pre className="card mono" style={{ margin: 0, padding: "var(--space-5)", overflowX: "auto", fontSize: "var(--text-sm)", lineHeight: 1.7, color: "var(--color-text)" }}>
            <code>{BADGE_SNIPPET}</code>
          </pre>
        </section>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>API</h2>
          <div className="card" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-sm)" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--color-border)" }}>
                  <th style={{ padding: "12px 16px", color: "var(--color-text-muted)", fontWeight: "var(--weight-regular)" }}>Method</th>
                  <th style={{ padding: "12px 16px", color: "var(--color-text-muted)", fontWeight: "var(--weight-regular)" }}>Path</th>
                  <th style={{ padding: "12px 16px", color: "var(--color-text-muted)", fontWeight: "var(--weight-regular)" }}>What it does</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map(([method, path, desc]) => (
                  <tr key={method + path} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td className="mono" style={{ padding: "10px 16px", color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>{method}</td>
                    <td className="mono" style={{ padding: "10px 16px", color: "var(--color-text)", whiteSpace: "nowrap" }}>{path}</td>
                    <td style={{ padding: "10px 16px", color: "var(--color-text-muted)" }}>{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-lg)" }}>Get full proof for your own contract</h2>
          <div className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "var(--space-3)", fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            <p style={{ margin: 0 }}>1. Add the Stellar source-build workflow to your contract repo (SEP-58 compatible).</p>
            <p style={{ margin: 0 }}>2. Release from a clean commit so GitHub Actions builds the WASM and produces an attestation.</p>
            <p style={{ margin: 0 }}>3. Deploy the built WASM to Stellar testnet.</p>
            <p style={{ margin: 0 }}>4. Look up your contract in Proofmark and run “Check again” to record the proof.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
