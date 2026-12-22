import type { ReactNode } from "react";
import { Button } from "../Button";
import { formatAmount } from "./AccountCard";

export function VaultCard({ id, title, note, balance, suggested, disabled, busy, error, next, onDeposit }: {
  id: string;
  title: string;
  note: string;
  balance: number | null;
  /** The deposit to try now. It gets the one white button. */
  suggested: boolean;
  disabled: boolean;
  busy: boolean;
  error?: string;
  /** What to do after a deposit here. */
  next?: ReactNode;
  onDeposit: () => void;
}) {
  return (
    <article className="vault" id={id}>
      <h2>{title}</h2>
      <p>{note}</p>
      <dl><dt>Your balance in this vault</dt><dd>{formatAmount(balance)} <small>USDC</small></dd></dl>
      <Button variant={suggested ? "primary" : "outline"} block onClick={onDeposit} disabled={disabled} aria-label={busy ? undefined : `Deposit 10 USDC into ${title}`}>
        {busy ? "Sending…" : "Deposit 10 USDC"}
      </Button>
      <p className="vault-error" role="alert">{error}</p>
      <p className="vault-next" role="status">{next}</p>
    </article>
  );
}
