export function ProofGraphic() {
  return (
    <svg viewBox="0 0 530 420" role="img" aria-label="Illustration of a contract being checked and verified" style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="lineFade" x1="0" x2="1">
          <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0" />
          <stop offset="50%" stopColor="var(--color-accent)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g data-graphic="card">
        <rect x="44" y="38" width="280" height="344" rx="20" fill="var(--color-surface)" stroke="var(--color-border-strong)" />
        <rect x="68" y="68" width="96" height="10" rx="5" fill="var(--neutral-700)" />
        <rect x="68" y="92" width="188" height="8" rx="4" fill="var(--neutral-800)" />
        <rect x="68" y="108" width="164" height="8" rx="4" fill="var(--neutral-800)" />
      </g>

      <g data-graphic="row">
        <rect x="68" y="146" width="232" height="54" rx="12" fill="var(--color-bg-subtle)" stroke="var(--color-border)" />
        <circle cx="92" cy="173" r="10" fill="var(--color-accent-soft)" stroke="var(--color-accent)" />
        <path d="M88 173l3 3 6-7" fill="none" stroke="var(--color-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="112" y="169" fill="var(--color-text)" fontSize="12" fontFamily="var(--font-sans-stack)">Contract code</text>
        <text x="112" y="186" fill="var(--color-text-muted)" fontSize="10" fontFamily="var(--font-mono-stack)">CDLZFC3…HGCYSC</text>
      </g>

      <g data-graphic="row">
        <rect x="68" y="214" width="232" height="54" rx="12" fill="var(--color-bg-subtle)" stroke="var(--color-border)" />
        <circle cx="92" cy="241" r="10" fill="oklch(0.76 0.16 155 / 0.12)" stroke="var(--color-verified)" />
        <path d="M88 241l3 3 6-7" fill="none" stroke="var(--color-verified)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="112" y="237" fill="var(--color-text)" fontSize="12" fontFamily="var(--font-sans-stack)">Source rebuild</text>
        <text x="112" y="254" fill="var(--color-text-muted)" fontSize="10" fontFamily="var(--font-sans-stack)">matched</text>
      </g>

      <g data-graphic="row">
        <rect x="68" y="282" width="232" height="54" rx="12" fill="var(--color-bg-subtle)" stroke="var(--color-border)" />
        <circle cx="92" cy="309" r="10" fill="oklch(0.76 0.16 155 / 0.12)" stroke="var(--color-verified)" />
        <path d="M88 309l3 3 6-7" fill="none" stroke="var(--color-verified)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <text x="112" y="305" fill="var(--color-text)" fontSize="12" fontFamily="var(--font-sans-stack)">GitHub record</text>
        <text x="112" y="322" fill="var(--color-text-muted)" fontSize="10" fontFamily="var(--font-sans-stack)">signed</text>
      </g>

      <g data-graphic="lines">
        <path d="M324 170 C360 170, 360 170, 392 170" stroke="url(#lineFade)" strokeWidth="1.5" fill="none" />
        <path d="M324 241 C370 241, 390 210, 420 200" stroke="url(#lineFade)" strokeWidth="1.5" fill="none" />
        <path d="M324 309 C370 309, 390 270, 420 240" stroke="url(#lineFade)" strokeWidth="1.5" fill="none" />
      </g>

      <g data-graphic="verdict">
        <rect x="344" y="118" width="164" height="132" rx="18" fill="var(--color-surface-raised)" stroke="var(--color-border-strong)" />
        <rect x="344" y="118" width="164" height="132" rx="18" fill="transparent" stroke="oklch(0.76 0.16 155 / 0.25)" />
        <text x="364" y="150" fill="var(--color-text-muted)" fontSize="10" fontFamily="var(--font-sans-stack)" letterSpacing="1">VERDICT</text>
        <circle cx="380" cy="184" r="16" fill="oklch(0.76 0.16 155 / 0.12)" stroke="var(--color-verified)" />
        <path d="M373 184l5 5 10-11" fill="none" stroke="var(--color-verified)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <text x="404" y="178" fill="var(--color-text)" fontSize="13" fontFamily="var(--font-sans-stack)">Verified</text>
        <text x="404" y="193" fill="var(--color-text-muted)" fontSize="9.5" fontFamily="var(--font-sans-stack)">rebuilt &amp; matched</text>
        <text x="364" y="232" fill="var(--color-text-faint)" fontSize="9" fontFamily="var(--font-mono-stack)">before you sign</text>
      </g>

      <g data-graphic="hashes" opacity="0.55">
        <text x="344" y="308" fill="var(--color-text-faint)" fontSize="9" fontFamily="var(--font-mono-stack)">source_sha256</text>
        <text x="344" y="324" fill="var(--color-text-muted)" fontSize="9" fontFamily="var(--font-mono-stack)">a1b2c3…e5f6</text>
        <text x="344" y="344" fill="var(--color-text-faint)" fontSize="9" fontFamily="var(--font-mono-stack)">rebuilt_hash</text>
        <text x="344" y="360" fill="var(--color-text-muted)" fontSize="9" fontFamily="var(--font-mono-stack)">a1b2c3…e5f6</text>
      </g>
    </svg>
  );
}
