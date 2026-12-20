import { VERDICTS, type VerdictState } from "@/lib/verdict";

export function VerdictBlock({ name, verdict }: { name: string; verdict: VerdictState }) {
  const { tone, full } = VERDICTS[verdict];
  return (
    <div>
      <h3 className="pm-verdict__tag">{name}</h3>
      <p className={`pm-verdict__line pm-verdict__line--${tone}`}>{full}</p>
    </div>
  );
}
