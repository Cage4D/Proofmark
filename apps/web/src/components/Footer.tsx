export function Footer() {
  return (
    <footer style={{ borderTop: "1px solid var(--color-border)", marginTop: "var(--space-10)" }}>
      <div style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "24px var(--space-6)", display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "var(--space-5)", flexWrap: "wrap", alignItems: "center" }}>
          <a href="https://github.com/Cage4D/Proofmark" target="_blank" rel="noreferrer noopener" style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>GitHub</a>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
            Verdict contract: <span className="mono" style={{ color: "var(--color-text-faint)" }}>pending</span>
          </span>
        </div>
        <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Testnet</p>
      </div>
    </footer>
  );
}
