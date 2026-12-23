"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ContractInfo } from "@proofmark/shared";
import { BadgeSnippet } from "@/components/BadgeSnippet";
import { Button, ButtonLink } from "@/components/Button";
import { ContractSearch } from "@/components/ContractSearch";
import { Message } from "@/components/Message";
import { ContractList, OnChainRecord, ProofDetails, ProofFacts, ProofFactsLoading } from "@/components/Proof";
import { notify } from "@/components/Toast";
import { VerdictPill } from "@/components/VerdictPill";
import { WaitNote } from "@/components/WaitNote";
import { api, apiErrorCode, apiErrorStatus, isUnreachable } from "@/lib/api";
import { shortId } from "@/lib/format";
import { badgeMarkdown } from "@/lib/links";
import { currentVerdict, isRunning } from "@/lib/proof";
import { isVerified } from "@/lib/verdict";

function registryNote(contract: ContractInfo) {
  const name = contract.registry?.name;
  return typeof name === "string" && name.startsWith("unverified/") ? "Name not reviewed by Registry" : null;
}

function NotLoaded({ error, network, id, onRetry }: { error: Error; network: string; id: string; onRetry: () => void }) {
  const status = apiErrorStatus(error);
  const code = apiErrorCode(error);
  if (status === 404 || status === 400) {
    return (
      <Message title={`We couldn't find ${shortId(id)} on ${network}.`} action={<div className="message-search"><ContractSearch /></div>}>
        Check the name or paste a contract ID (starts with C).
      </Message>
    );
  }
  const reason = isUnreachable(error)
    ? "We couldn't reach Proofmark. Try again in a minute."
    : status === 503 || code === "RPC_DOWN"
      ? `Stellar ${network} isn't answering right now. Try again in a minute.`
      : "Something went wrong on our side. Try again in a minute.";
  return (
    <Message title="We couldn't load this contract." action={<Button variant="primary" onClick={onRetry}>Retry</Button>}>
      {reason}
    </Message>
  );
}

export function ContractPageClient({ network, contractId }: { network: string; contractId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["contract", network, contractId];

  const contractQuery = useQuery({
    queryKey,
    queryFn: () => api.getContract(network, contractId),
    refetchInterval: ({ state }) => (state.data?.checks.some(isRunning) ? 5000 : false),
  });

  // The verdict settles in once, and only if the visitor watched the check run.
  const pending = contractQuery.data ? currentVerdict(contractQuery.data.verdict.level, contractQuery.data.checks) === "CHECKING" : false;
  const [watched, setWatched] = useState(false);
  useEffect(() => { if (pending) setWatched(true); }, [pending]);

  const verify = useMutation({
    mutationFn: () => api.verifyContract(network, contractId),
    onSuccess: () => {
      notify("Checking this contract…");
      return queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => notify(
      apiErrorStatus(error) === 429
        ? "You've checked this a lot. Try again in a minute."
        : "We couldn't start a new check. Try again in a minute.",
    ),
  });

  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const name = contractQuery.data?.contract.displayName;
  useEffect(() => { if (name) document.title = `Proofmark: ${name}`; }, [name]);

  if (contractQuery.isPending) {
    return (
      <main className="proof-head pm-grid">
        <div className="wrap">
          <div><span className="sr-only" role="status">Loading this contract</span><p className="proof-kind">Contract</p><h1 className="proof-title">{shortId(contractId)}</h1><i className="sk sk--name" /><WaitNote /></div>
          <ProofFactsLoading />
        </div>
      </main>
    );
  }
  if (contractQuery.isError && !contractQuery.data) {
    return <main className="wrap message-page"><NotLoaded error={contractQuery.error} network={network} id={contractId} onRetry={() => contractQuery.refetch()} /></main>;
  }

  const { contract, wasm, verdict, checks, sharedWith } = contractQuery.data;
  const state = currentVerdict(verdict.level, checks);
  const running = checks.some(isRunning);
  const checkAgain = (
    <Button variant={isVerified(state) ? "outline" : "primary"} onClick={() => verify.mutate()} disabled={running || verify.isPending}>
      {running || verify.isPending ? "Checking…" : "Check again"}
    </Button>
  );

  return (
    <main>
      <section className="proof-head pm-grid">
        <div className="wrap">
          <div>
            <p className="proof-kind">Contract on Stellar {contract.network}</p>
            <h1 className="proof-title">{contract.displayName ?? shortId(contract.id)}</h1>
            <div aria-live="polite">
              <div key={String(pending)} className={watched && !pending ? "verdict-in" : undefined}>
              <VerdictPill verdict={state} large />
              <p className="proof-reason">{state === "CHECKING" ? "Checking this contract…" : verdict.reason}</p>
            </div>
            </div>
            {registryNote(contract) && <p className="proof-note">{registryNote(contract)}</p>}
            <div className="proof-actions">
              {(isVerified(state) || contract.isBuiltIn) && <ButtonLink href="/demo" variant="primary">Try the before-you-sign check</ButtonLink>}
              {!contract.isBuiltIn && checkAgain}
            </div>
          </div>
          <ProofFacts wasm={wasm} checks={checks} checkedAt={verdict.checkedAt} contractId={contract.id} builtIn={contract.isBuiltIn} />
        </div>
      </section>

      <div className="wrap proof-body">
        {!contract.isBuiltIn && <ProofDetails wasm={wasm} checks={checks} />}
        <OnChainRecord txHash={wasm?.onchainTxHash} codeHash={wasm?.hash} />
        {!contract.isBuiltIn && (
          <BadgeSnippet
            verdict={state}
            display={badgeMarkdown(contract.network, shortId(contract.id), origin)}
            markdown={badgeMarkdown(contract.network, contract.id, origin)}
          />
        )}
        {!!sharedWith?.length && <ContractList title="Other contracts using this code" contracts={sharedWith} />}
      </div>
    </main>
  );
}
