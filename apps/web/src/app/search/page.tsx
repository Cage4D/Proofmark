"use client";

import "./search.css";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";
import { Button } from "@/components/Button";
import { ContractSearch } from "@/components/ContractSearch";
import { Message } from "@/components/Message";
import { WaitNote } from "@/components/WaitNote";
import { api, apiErrorStatus, isUnreachable } from "@/lib/api";
import { shortId } from "@/lib/format";
import { useStartOver } from "@/lib/queries";
import { INVALID_QUERY, parseQuery } from "@/lib/query";

type Match = { contractId?: string; displayName?: string | null };

function Matches({ q, network, matches }: { q: string; network: string; matches: Match[] }) {
  return (
    <section>
      <h2>Matches for &quot;{q}&quot;</h2>
      <ul className="pm-list">
        {matches.filter((m) => m.contractId).map(({ contractId, displayName }) => (
          <li key={contractId} className="result">
            <Link className="cover-link" href={`/c/${network}/${contractId}`}>{displayName || shortId(contractId!)}</Link>
            <span>{displayName ? shortId(contractId!) : "no Registry name"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Results({ q }: { q: string }) {
  const router = useRouter();
  const lookup = useQuery({ queryKey: ["lookup", q], queryFn: () => api.lookup(q) });
  const startOver = useStartOver(["lookup", q]);
  const { kind, network = "testnet", contractId, wasmHash, matches = [] } = lookup.data ?? {};

  // Exactly one answer: go straight to its page.
  const target =
    kind === "contract" && contractId ? `/c/${network}/${contractId}`
    : kind === "wasm" && wasmHash ? `/w/${network}/${wasmHash}`
    : null;
  useEffect(() => { if (target) router.replace(target); }, [target, router]);

  if (lookup.isPending || target) {
    return <><p className="looking" role="status">Looking up {shortId(q)}…</p><WaitNote /></>;
  }

  if (lookup.isError && apiErrorStatus(lookup.error) !== 404) {
    const status = apiErrorStatus(lookup.error);
    if (status === 400) return <Message level="h2" title={INVALID_QUERY} />;
    return (
      <Message level="h2" title={isUnreachable(lookup.error) ? "We couldn't reach Proofmark." : status === 503 ? "Stellar testnet isn't answering right now." : "We couldn't finish that lookup."} action={<Button onClick={startOver}>Retry</Button>}>
        Try again in a minute.
      </Message>
    );
  }
  if (kind === "invalid") return <Message level="h2" title={INVALID_QUERY} />;
  if (kind === "many" && matches.length) return <Matches q={q} network={network} matches={matches as Match[]} />;
  return (
    <Message level="h2" title={`We couldn't find ${q} on testnet.`}>
      Check the name or paste a contract ID (starts with C).
    </Message>
  );
}

function Search() {
  const raw = (useSearchParams().get("q") ?? "").trim();
  const q = parseQuery(raw);
  return (
    <>
      <ContractSearch defaultValue={raw} autoFocus={!raw} error={raw && !q ? INVALID_QUERY : undefined} />
      <div className="results">{q && <Results key={q} q={q} />}</div>
    </>
  );
}

export default function SearchPage() {
  return (
    <main className="wrap search-page">
      <h1>Look up a contract</h1>
      <Suspense><Search /></Suspense>
    </main>
  );
}
