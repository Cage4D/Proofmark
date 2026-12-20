import { CopyButton } from "./CopyButton";
import { VERDICTS, type VerdictState } from "@/lib/verdict";

export function Badge({ verdict }: { verdict: VerdictState }) {
  const { tone, badge } = VERDICTS[verdict];
  return <span className={`pm-badge pm-badge--${tone}`}><span>proofmark</span><b>{badge}</b></span>;
}

export function BadgeSnippet({ verdict, display, markdown }: {
  verdict: VerdictState;
  /** What the box shows, with the id shortened. Copy always copies `markdown`. */
  display: string;
  markdown: string;
}) {
  return (
    <div className="pm-box">
      <div className="pm-box__top"><b>Show this in your README</b><span>Markdown</span></div>
      <div className="badge-preview"><Badge verdict={verdict} /></div>
      <pre>{display}</pre>
      <div className="badge-foot">
        <span>The badge updates itself if the contract&apos;s code changes.</span>
        <CopyButton value={markdown} label="badge markdown" />
      </div>
    </div>
  );
}
