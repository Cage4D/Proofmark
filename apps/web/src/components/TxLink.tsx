import { ArrowSquareOut } from "@phosphor-icons/react";

export function TxLink({ hash, href }: { hash: string; href?: string }) {
  const short = `${hash.slice(0, 8)}…${hash.slice(-8)}`;
  return (
    <a
      href={href ?? `https://stellar.expert/explorer/testnet/tx/${hash}`}
      target="_blank"
      rel="noreferrer noopener"
      style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "var(--text-sm)" }}
      aria-label="View transaction on Stellar Expert"
    >
      <span className="mono">{short}</span>
      <ArrowSquareOut size={14} aria-hidden="true" />
    </a>
  );
}
