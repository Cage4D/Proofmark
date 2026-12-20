import type { ReactNode } from "react";
import { CopyButton } from "./CopyButton";

const TOKEN = /(\/\/.*)|('[^'\n]*'|"[^"\n]*")|\b(import|from|const|await|if|else|return)\b/g;

/** Three colours: comments dim, strings accent, keywords white. */
function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    out.push(code.slice(last, m.index));
    const kind = m[1] ? "c" : m[2] ? "s" : "k";
    out.push(<span key={m.index} className={`pm-code-${kind}`}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(code.slice(last));
  return out;
}

export function CodeBlock({ title, aside, code, copy }: { title: string; aside?: string; code: string; copy?: boolean }) {
  return (
    <div className="pm-box">
      <div className="pm-box__top">
        <b>{title}</b>
        {copy ? <CopyButton value={code} label={title} /> : <span className="mono">{aside}</span>}
      </div>
      <pre data-lenis-prevent="">{highlight(code)}</pre>
    </div>
  );
}
