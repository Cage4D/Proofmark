"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode, type Ref } from "react";
import type { Decision, GuardContract, Network, PreviousCode, TokenMove } from "@proofmark/shared";
import { Button } from "./Button";
import { TokenMoves } from "./TokenMoves";
import { VerdictPill } from "./VerdictPill";
import { WaitNote } from "./WaitNote";
import { shortId } from "@/lib/format";
import { isVerified, VERDICTS } from "@/lib/verdict";

export type GuardRow = Pick<GuardContract, "contractId" | "level" | "isBuiltIn"> & {
  name: string;
  reason?: string;
  previousCode?: PreviousCode | null;
};

export type GuardState =
  | { status: "checking" }
  | { status: "failed"; message: string }
  | { status: "ready"; decision: Decision; summary: string; contracts: GuardRow[]; moves?: TokenMove[]; unexpected?: TokenMove[]; account?: string };

type GuardFinding = Extract<GuardState, { status: "ready" }>;

/** A double-click on the button that opened the dialog lands its second press on the backdrop. */
const BACKDROP_READY_MS = 600;

const countUnproven = (rows: GuardRow[]) => rows.filter((r) => r.level === "NONE").length;

/** An upgrade swaps a contract's code without changing its ID, so an old verdict says nothing about the new code. */
export function codeChanged({ level }: PreviousCode) {
  return `This contract's code has changed since we last checked it. The old code was “${VERDICTS[level].full}”.`;
}

function ContractRow({ row, short, network }: { row: GuardRow; short?: boolean; network?: Network }) {
  const id = shortId(row.contractId);
  return (
    <li className="pm-row guard-row">
      <span className="pm-who">{row.name}<small title={row.contractId}>{network ? <Link href={`/c/${network}/${row.contractId}`}>{id}</Link> : id}</small></span>
      <VerdictPill verdict={row.level} short={short} />
      {row.reason && <span className="guard-row__why">{row.reason}</span>}
      {row.previousCode && <span className="guard-row__why guard-row__changed">{codeChanged(row.previousCode)}</span>}
    </li>
  );
}

function describePayments(moves: TokenMove[]) {
  return moves.length === 1
    ? `${moves[0].amount} ${moves[0].asset} goes to an address this call doesn't name`
    : `${moves.length} payments go to addresses this call doesn't name`;
}

function describeUnproven(count: number) {
  return count === 1 ? "1 contract here has no build proof" : `${count} contracts here have no build proof`;
}

function StopAlert({ decision, contracts, moves = [], unexpected = [] }: {
  decision: Decision;
  contracts: GuardRow[];
  moves?: TokenMove[];
  unexpected?: TokenMove[];
}) {
  if (decision === "OK") return null;
  if (decision === "BLOCK") {
    return <div className="pm-alert alert-bad">This contract&apos;s code does not match its published source.</div>;
  }
  const unproven = contracts.filter((c) => c.level === "NONE");
  return (
    <div className="pm-alert">
      <div>
        {unproven.length === 1 && <p>{unproven[0].name} isn&apos;t verified. Nobody has shown this code matches a published source.</p>}
        {unproven.length > 1 && <p>{unproven.length} contracts aren&apos;t verified. Nobody has shown their code matches a published source.</p>}
        {unexpected.length > 0 && <p>{describePayments(unexpected)}. Don&apos;t sign unless you expected that.</p>}
        {unexpected.length === 0 && moves.length > 0 && <p>The Stellar assets it moves don&apos;t go to any unnamed address.</p>}
      </div>
    </div>
  );
}

/** The result itself, without any buttons: in the dialog and on the "Check a transaction" page. `network` links each contract to its page. */
export function GuardFindings({ result, network }: { result: GuardFinding; network?: Network }) {
  // What matters first, built-in contracts last.
  const contracts = [...result.contracts].sort((a, b) => Number(a.isBuiltIn) - Number(b.isBuiltIn));
  const names = new Map(contracts.map((c) => [c.contractId, c.name]));
  return (
    <>
      <p className="pm-dialog__lede">{result.summary}</p>
      <StopAlert decision={result.decision} contracts={contracts} moves={result.moves} unexpected={result.unexpected} />
      <ul>{contracts.map((c) => <ContractRow key={c.contractId} row={c} network={network} />)}</ul>
      {result.moves && <TokenMoves moves={result.moves} unexpected={result.unexpected} account={result.account} names={names} />}
      {contracts.some((c) => isVerified(c.level)) && (
        <p className="guard-limit">Verified means the code matches its published source. It doesn&apos;t mean the code is safe.</p>
      )}
    </>
  );
}

/** The before-you-sign check. Frameless: GuardModal puts it in a modal. */
export function GuardDialog({ state, acknowledged = false, signing = false, safeRef, titleId, onAcknowledge, onSign, onCancel, onRetry }: {
  state: GuardState;
  acknowledged?: boolean;
  signing?: boolean;
  /** The button that gets focus first: never "Sign anyway". */
  safeRef?: Ref<HTMLButtonElement>;
  titleId?: string;
  onAcknowledge?: (checked: boolean) => void;
  onSign?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
}) {
  const ready = state.status === "ready" ? state : null;
  const unproven = ready ? countUnproven(ready.contracts) : 0;
  const stop = ready && ready.decision !== "OK";

  return (
    <div className="pm-dialog pm-dialog--float">
      <h2 className="dialog-title" id={titleId}>Before you sign</h2>
      <div className="dialog-scroll" data-lenis-prevent="" aria-live="polite">
        {state.status === "checking" && (
          <>
            <p className="pm-dialog__lede">Checking the contracts in this transaction…</p>
            <div aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="pm-row"><i className="sk sk--name" /><VerdictPill verdict="CHECKING" /></div>)}
            </div>
            <WaitNote />
          </>
        )}
        {state.status === "failed" && <div className="pm-alert alert-plain">We couldn&apos;t check this transaction: {state.message}</div>}
        {ready && (
          <>
            <GuardFindings result={ready} />
            {ready.decision === "WARN" && (
              <label className="pm-check">
                <input type="checkbox" checked={acknowledged} onChange={(e) => onAcknowledge?.(e.target.checked)} />
                I understand {[unproven > 0 && describeUnproven(unproven), ready.unexpected?.length && describePayments(ready.unexpected)].filter(Boolean).join(", and ")}.
              </label>
            )}
          </>
        )}
      </div>
      <div className="pm-dialog__act">
        {stop ? (
          <>
            <Button ref={safeRef} variant="accent" onClick={onCancel} disabled={signing}>Don&apos;t sign</Button>
            {ready.decision === "WARN" && (
              <Button variant="ghost" onClick={onSign} disabled={!acknowledged || signing}>{signing ? "Sending…" : "Sign anyway"}</Button>
            )}
          </>
        ) : ready ? (
          <>
            <Button ref={safeRef} variant="primary" onClick={onSign} disabled={signing}>{signing ? "Sending…" : "Continue to sign"}</Button>
            <Button variant="ghost" onClick={onCancel} disabled={signing}>Cancel</Button>
          </>
        ) : (
          <>
            {state.status === "failed" && <Button variant="outline" onClick={onRetry}>Try again</Button>}
            <Button ref={safeRef} variant="ghost" onClick={onCancel}>Cancel</Button>
          </>
        )}
      </div>
      <Link className="dialog-how" href="/how">How Proofmark checks this</Link>
    </div>
  );
}

/** Modal wrapper: the page behind is inert, Tab stays inside, Escape is Don't sign or Cancel. */
export function GuardModal({ signing, onCancel, state, ...rest }: Omit<Parameters<typeof GuardDialog>[0], "safeRef" | "titleId">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const openedAt = useRef(0);

  useEffect(() => {
    const el = dialog.current;
    const trigger = document.activeElement as HTMLElement | null;
    el?.showModal();
    openedAt.current = performance.now();
    // React has already removed the dialog by now, so the browser won't hand focus back itself.
    return () => { el?.close(); trigger?.focus(); };
  }, []);
  useEffect(() => safe.current?.focus(), [state.status]);

  const cancel = () => { if (!signing) onCancel?.(); };

  function keepTabInside(e: React.KeyboardEvent) {
    if (e.key !== "Tab") return;
    const stops = [...dialog.current!.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled)")];
    const edge = e.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement !== edge) return;
    e.preventDefault();
    (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
  }

  return (
    <dialog
      ref={dialog}
      className="guard-modal"
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); cancel(); }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && performance.now() - openedAt.current > BACKDROP_READY_MS) cancel(); }}
      onKeyDown={keepTabInside}
    >
      <GuardDialog {...rest} state={state} signing={signing} onCancel={cancel} safeRef={safe} titleId={titleId} />
    </dialog>
  );
}

/** A still of the dialog for the home page. The whole card is one link to the demo, so it has no dead buttons. */
export function GuardPreview({ summary, alert, contracts, actions }: {
  summary: string;
  alert?: string;
  contracts: GuardRow[];
  actions: ReactNode;
}) {
  const safe = contracts.every((c) => c.isBuiltIn || isVerified(c.level));
  return (
    <div className="pm-dialog guard-preview">
      <h4>Before you sign</h4>
      <p className="pm-dialog__lede">{summary}</p>
      {alert && <div className="pm-alert">{alert}</div>}
      <ul>{contracts.map((c) => <ContractRow key={c.contractId} row={c} short />)}</ul>
      <div className="pm-dialog__act" aria-hidden="true">{actions}</div>
      <Link className="cover-link" href="/demo"><span className="sr-only">{safe ? "Try a verified deposit in the demo" : "Try the copycat deposit in the demo"}</span></Link>
    </div>
  );
}
