import type { ReactNode } from "react";
import { GuardPreview, type GuardRow } from "../GuardDialog";
import { VerdictBlock } from "../VerdictBlock";
import type { VerdictState } from "@/lib/verdict";

/** One side of "Same button. Different code." The result is always there already: it never shows "Checking…". */
export function DuelSide({ name, verdict, summary, alert, contracts, actions, note }: {
  name: string;
  verdict: VerdictState;
  summary: string;
  alert?: string;
  contracts: GuardRow[];
  actions: ReactNode;
  note: string;
}) {
  return (
    <div className="side">
      <VerdictBlock name={name} verdict={verdict} />
      <GuardPreview summary={summary} alert={alert} contracts={contracts} actions={actions} />
      <p className="side-note">{note}</p>
    </div>
  );
}
