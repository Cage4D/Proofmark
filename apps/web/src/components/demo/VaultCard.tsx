import { Button } from "../Button";
import { formatAmount } from "./AccountCard";

export function VaultCard({ title, note, balance, disabled, busy, error, onDeposit }: {
  title: string;
  note?: string;
  balance: number | null;
  disabled: boolean;
  busy: boolean;
  error?: string;
  onDeposit: () => void;
}) {
  return (
    <article className="vault">
      <h2>{title}</h2>
      {note && <p>{note}</p>}
      <dl><dt>Your balance in this vault</dt><dd>{formatAmount(balance)} <small>USDC</small></dd></dl>
      <Button variant="primary" block onClick={onDeposit} disabled={disabled} aria-label={busy ? undefined : `Deposit 10 USDC into ${title}`}>
        {busy ? "Sending…" : "Deposit 10 USDC"}
      </Button>
      <p className="vault-error" role="alert">{error}</p>
    </article>
  );
}
