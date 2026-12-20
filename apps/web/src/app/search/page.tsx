"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";
import { SearchBox } from "@/components/SearchBox";
import { ErrorState, Skeleton } from "@/components/States";
import { api, ApiError } from "@/lib/api";

function shortId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 8)}…${id.slice(-6)}`;
}

function SearchInner() {
  const params = useSearchParams();
  const router = useRouter();
  const q = (params.get("q") ?? "").trim();

  const lookup = useQuery({
    queryKey: ["lookup", q],
    queryFn: () => api.lookup(q, "testnet"),
    enabled: q.length > 0,
    retry: (failureCount, error) => {
      const status = (error as ApiError).status;
      if (status && status >= 400 && status < 500 && status !== 429) return false;
      return failureCount < 1;
    },
  });

  useEffect(() => {
    if (lookup.data?.kind === "contract" && lookup.data.contractId) {
      router.replace(`/c/${lookup.data.network ?? "testnet"}/${lookup.data.contractId}`);
    }
    if (lookup.data?.kind === "wasm" && lookup.data.wasmHash) {
      router.replace(`/w/${lookup.data.network ?? "testnet"}/${lookup.data.wasmHash}`);
    }
  }, [lookup.data, router]);

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-5)" }}>
        <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Search</h1>
        <p style={{ color: "var(--color-text-muted)", margin: 0 }}>
          Look up a Registry name, contract ID, or code fingerprint.
        </p>
        <SearchBox id="site-search" defaultValue={q} />

        {!q && (
          <div className="card" style={{ padding: "var(--space-6)" }}>
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>
              Enter a query to look up a contract.
            </p>
          </div>
        )}

        {q && lookup.isLoading && (
          <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)" }}>
            <p style={{ margin: 0 }}>Looking up {q}…</p>
            <Skeleton lines={3} />
          </div>
        )}

        {q && lookup.isError && (() => {
          const err = lookup.error as ApiError;
          const rpcDown = err.code === "RPC_DOWN" || err.status === 503;
          return (
            <ErrorState
              title={rpcDown ? "Stellar testnet isn't answering right now." : "We couldn't complete that lookup."}
              body={rpcDown ? "Try again in a minute." : err.message}
              onRetry={() => lookup.refetch()}
            />
          );
        })()}

        {q && lookup.data?.kind === "not_found" && (
          <div className="card" style={{ padding: "var(--space-6)" }}>
            <p style={{ margin: 0, fontWeight: "var(--weight-medium)" }}>We couldn&apos;t find {q} on testnet.</p>
            <p style={{ margin: "8px 0 0", color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
              Check the name or paste a contract ID (starts with C).
            </p>
          </div>
        )}

        {q && lookup.data?.kind === "invalid" && (
          <div className="card" style={{ padding: "var(--space-6)" }}>
            <p style={{ margin: 0, color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>
              That doesn&apos;t look like a Registry name, contract ID or code fingerprint.
            </p>
          </div>
        )}

        {q && lookup.data?.kind === "many" && (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>Matches for “{q}”</p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "1px", background: "var(--color-border)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
              {(lookup.data.matches ?? []).map((m, i) => {
                const id = String((m as { contractId?: string }).contractId ?? "");
                const name = (m as { displayName?: string }).displayName;
                if (!id) return null;
                return (
                  <li key={id + i} style={{ background: "var(--color-surface)" }}>
                    <Link href={`/c/${lookup.data?.network ?? "testnet"}/${id}`} style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-4)", padding: "14px 18px", textDecoration: "none", color: "inherit" }}>
                      <span style={{ fontSize: "var(--text-sm)" }}>{name ?? shortId(id)}</span>
                      <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{shortId(id)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {q && lookup.data?.kind === "wasm" && (
          <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)" }}>
            <p style={{ margin: 0, fontWeight: "var(--weight-medium)" }}>Code fingerprint found</p>
            <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
              This is a code fingerprint (WASM hash). A details page for code fingerprints isn&apos;t available yet.
            </p>
            {lookup.data.wasmHash && <p className="mono" style={{ margin: 0, fontSize: "var(--text-sm)", overflowWrap: "anywhere" }}>{lookup.data.wasmHash}</p>}
            {Array.isArray(lookup.data.matches) && lookup.data.matches.length > 0 && (
              <div style={{ display: "grid", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>Contracts using this code:</p>
                {(lookup.data.matches as Array<{ contractId?: string; displayName?: string }>).map((m, i) => {
                  const id = m.contractId;
                  if (!id) return null;
                  return (
                    <Link key={id + i} href={`/c/${lookup.data?.network ?? "testnet"}/${id}`} style={{ fontSize: "var(--text-sm)" }}>
                      {m.displayName ?? shortId(id)}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {q && lookup.data?.kind === "contract" && (
          <div className="card" style={{ padding: "var(--space-6)" }}>
            <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Opening contract…</p>
          </div>
        )}
      </div>
    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}><p className="muted">Loading…</p></main>}>
      <SearchInner />
    </Suspense>
  );
}
