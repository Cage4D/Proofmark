"use client";

import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { inspectTransaction } from "@proofmark/guard";
import type { Network } from "@proofmark/shared";
import { Button } from "@/components/Button";
import { GuardFindings } from "@/components/GuardDialog";
import { WaitNote } from "@/components/WaitNote";
import { wakeServer } from "@/lib/api";
import { shortId } from "@/lib/format";
import { API_BASE } from "@/lib/links";
import { buildExample, readSourceAccount, takeHandedOffTransaction, TRANSACTION_EXAMPLES, type TransactionExample } from "@/lib/transactions";

const NETWORKS: { id: Network; label: string }[] = [{ id: "testnet", label: "Testnet" }, { id: "mainnet", label: "Mainnet" }];

export function CheckForm() {
  const [xdr, setXdr] = useState("");
  const [network, setNetwork] = useState<Network>("testnet");
  const [example, setExample] = useState<TransactionExample | null>(null);
  useEffect(() => { setXdr((current) => current || takeHandedOffTransaction()); }, []);

  const check = useMutation({
    mutationFn: async (input: { xdr: string; network: Network }) => {
      await wakeServer();
      const [result, account] = await Promise.all([
        inspectTransaction(input.xdr, { network: input.network, apiBase: API_BASE }),
        readSourceAccount(input.xdr, input.network),
      ]);
      return { result, account };
    },
  });

  // A result belongs to the transaction it was made for, so editing the box clears it.
  function edit(next: { xdr?: string; network?: Network }) {
    if (next.xdr !== undefined) setXdr(next.xdr);
    if (next.network) setNetwork(next.network);
    setExample(null);
    check.reset();
  }

  async function tryExample(picked: TransactionExample) {
    const built = await buildExample(picked);
    edit({ xdr: built, network: picked.network });
    setExample(picked);
    check.mutate({ xdr: built, network: picked.network });
  }

  const { data } = check;
  return (
    <div className="check-grid">
      <form onSubmit={(e) => { e.preventDefault(); if (xdr.trim()) check.mutate({ xdr: xdr.trim(), network }); }}>
        <label htmlFor="xdr">Unsigned transaction (XDR)</label>
        <textarea
          id="xdr"
          value={xdr}
          onChange={(e) => edit({ xdr: e.target.value })}
          placeholder="AAAAAgAAAAA…"
          rows={8}
          spellCheck={false}
          autoComplete="off"
          aria-describedby="xdr-help"
        />
        <p id="xdr-help">{example ? `This example ${example.about}.` : "Wallets and developer tools show it before you sign. It holds no keys, and we never ask for any."}</p>
        <div className="check-foot">
          <fieldset>
            <legend className="sr-only">Network</legend>
            {NETWORKS.map(({ id, label }) => (
              <label key={id}>
                <input type="radio" name="network" value={id} checked={network === id} onChange={() => edit({ network: id })} />
                {label}
              </label>
            ))}
          </fieldset>
          <Button type="submit" variant="primary" disabled={!xdr.trim() || check.isPending}>{check.isPending ? "Checking…" : "Check this transaction"}</Button>
        </div>
        <div className="pm-chips">
          Try a real one:{" "}
          {TRANSACTION_EXAMPLES.map((ex) => (
            <button key={ex.label} type="button" className="pm-chip" disabled={check.isPending} onClick={() => void tryExample(ex)}>{ex.label}</button>
          ))}
        </div>
      </form>

      <section className="pm-dialog check-result" aria-labelledby="check-result" aria-live="polite">
        <h2 className="dialog-title" id="check-result">Before you sign</h2>
        {data ? (
          <GuardFindings
            network={data.result.network}
            result={{
              ...data.result,
              status: "ready",
              account: data.account,
              contracts: data.result.contracts.map((c) => ({ ...c, name: c.displayName ?? `${c.isBuiltIn ? "Stellar asset" : "Contract"} ${shortId(c.contractId)}` })),
            }}
          />
        ) : check.isPending ? (
          <>
            <p className="pm-dialog__lede">Checking the contracts in this transaction…</p>
            <div aria-hidden="true">{[0, 1].map((i) => <div key={i} className="pm-row"><i className="sk sk--name" /></div>)}</div>
            <WaitNote />
          </>
        ) : check.isError ? (
          <div className="pm-alert alert-plain">We couldn&apos;t check this transaction: {check.error.message}</div>
        ) : (
          <p className="pm-dialog__lede">
            The result shows up here. To see the check stop a copycat before a real testnet deposit, <Link href="/demo">try the demo</Link>.
          </p>
        )}
      </section>
    </div>
  );
}
