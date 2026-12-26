"use client";

import { useQuery } from "@tanstack/react-query";
import { Button, ButtonLink } from "@/components/Button";
import { ContractSearch } from "@/components/ContractSearch";
import { Message } from "@/components/Message";
import { ContractList, OnChainRecord, ProofDetails, ProofFacts, ProofFactsLoading } from "@/components/Proof";
import { VerdictPill } from "@/components/VerdictPill";
import { WaitNote } from "@/components/WaitNote";
import { api, apiErrorStatus, isUnreachable } from "@/lib/api";
import { currentVerdict, isRunning } from "@/lib/proof";
import { isVerified } from "@/lib/verdict";

export function WasmPageClient({ network, hash }: { network: string; hash: string }) {
  const query = useQuery({
    queryKey: ["wasm", network, hash],
    queryFn: () => api.getWasm(network, hash),
    refetchInterval: ({ state }) => (state.data?.checks.some(isRunning) ? 5000 : false),
  });

  if (query.isError && !query.data) {
    const status = apiErrorStatus(query.error);
    return (
      <main className="wrap message-page">
        {status === 404 || status === 400 ? (
          <Message title={`We couldn't find this code fingerprint on ${network}.`} action={<div className="message-search"><ContractSearch /></div>}>
            Check the fingerprint, or look up a contract instead.
          </Message>
        ) : (
          <Message title="We couldn't load this code fingerprint." action={<Button variant="primary" onClick={() => query.refetch()}>Retry</Button>}>
            {isUnreachable(query.error) ? "We couldn't reach Proofmark. Try again in a minute." : status === 503 ? `Stellar ${network} isn't answering right now. Try again in a minute.` : "Something went wrong on our side. Try again in a minute."}
          </Message>
        )}
      </main>
    );
  }

  const data = query.data;
  const state = data ? currentVerdict(data.verdict.level, data.checks) : "CHECKING";
  return (
    <main>
      <section className="proof-head pm-grid">
        <div className="wrap">
          <div>
            <p className="proof-kind">Code fingerprint on Stellar {network}</p>
            <h1 className="proof-title proof-title--hash">{hash}</h1>
            {data ? (
              <>
                <VerdictPill verdict={state} large />
                <p className="proof-reason">{state === "CHECKING" ? "Checking this code…" : data.verdict.reason}</p>
                <div className="proof-actions"><ButtonLink href="/demo" variant="primary">Try the before-you-sign check</ButtonLink></div>
              </>
            ) : <><i className="sk sk--name" /><WaitNote /></>}
          </div>
          {data ? <ProofFacts wasm={data.wasm} checks={data.checks} checkedAt={data.verdict.checkedAt} proven={isVerified(data.verdict.level)} /> : <ProofFactsLoading />}
        </div>
      </section>
      {data && (
        <div className="wrap proof-body">
          {data.contracts.length > 0
            ? <ContractList title="Contracts using this code" contracts={data.contracts} />
            : <p className="pm-empty">We haven&apos;t seen a contract running this code yet.</p>}
          <ProofDetails wasm={data.wasm} checks={data.checks} />
          <OnChainRecord txHash={data.wasm.onchainTxHash} codeHash={data.wasm.hash} />
        </div>
      )}
    </main>
  );
}
