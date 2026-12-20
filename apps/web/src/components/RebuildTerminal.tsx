const BAR = 30;

export function RebuildTerminal({ title, duration, steps, result, progress = 1, typed = Infinity, rebuilt, onchain }: {
  title: string;
  duration?: string;
  steps: string[];
  result: "matched" | "mismatch" | "running";
  progress?: number;
  /** How many characters of the steps are showing. The rest keeps its space. */
  typed?: number;
  rebuilt?: string;
  onchain: string;
}) {
  const filled = Math.round(BAR * progress);
  const before = steps.map((_, i) => steps.slice(0, i).join("").length);
  const unfinished = result !== "running" && progress < 1;
  return (
    <div className="pm-board">
      <div className="pm-term" data-lenis-prevent="">
        <div className="pm-term__ttl"><span>{title}</span><span>{duration}</span></div>
        {steps.map((s, i) => {
          const shown = Math.max(0, typed - before[i]);
          return (
            <div key={s} className={typed < before[i] ? "term-later" : undefined}>
              <span className="pm-term__d">$</span> {s.slice(0, shown)}<span className="term-later">{s.slice(shown)}</span>
            </div>
          );
        })}
        <div className="pm-prog" aria-hidden="true">
          {Array.from({ length: BAR }, (_, i) => <i key={i} className={i < filled ? undefined : "o"} />)}
        </div>
        <div className={unfinished ? "term-later" : undefined}>
          {result === "matched" && <><span className="pm-term__ok">Matched.</span> The rebuilt code is identical to the code on testnet.</>}
          {result === "mismatch" && <><span className="term-bad">Didn&apos;t match.</span> The published source builds different code from what is on-chain.</>}
          {result === "running" && "Rebuilding…"}
        </div>
      </div>
      {rebuilt && (
        <div className="hashes">
          <div className="pm-hash"><small>Code we rebuilt</small><code>{rebuilt}</code></div>
          <div className="hashes-sign">{result === "mismatch" ? "≠" : "="}</div>
          <div className="pm-hash"><small>Code on Stellar testnet</small><code>{onchain}</code></div>
        </div>
      )}
    </div>
  );
}
