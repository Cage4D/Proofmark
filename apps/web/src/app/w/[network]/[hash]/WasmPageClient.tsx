"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { VerdictBanner } from "@/components/VerdictBanner";
import type { Level as VerdictLevel } from "@proofmark/shared";
import { FactList } from "@/components/FactList";
import { CopyField } from "@/components/CopyField";
import { ProofRow, type CheckMethod, type CheckStatus } from "@/components/ProofRow";
import { Skeleton, ErrorState } from "@/components/States";
import type { Check } from "@proofmark/shared";

function shortHash(v: string) {
  if (v.length <= 20) return v;
  return `${v.slice(0, 10)}…${v.slice(-8)}`;
}
function shortId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 8)}…${id.slice(-6)}`;
}
function timeText(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}
function detailsFromEvidence(check: Check): { label: string; value: string }[] {
  const d = (check.details ?? {}) as Record<string, unknown>;
  const rows: { label: string; value: string }[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") rows.push({ label: k, value: String(v) });
  }
  return rows;
}
function orderMethods(checks: Check[]) {
  const order: CheckMethod[] = ["SEP58_REBUILD", "SEP55_ATTESTATION", "META_PARSE", "STELLAR_EXPERT"];
  return [...checks].sort((a, b) => order.indexOf(a.method as CheckMethod) - order.indexOf(b.method as CheckMethod));
}

export function WasmPageClient() {
  const params = useParams<{ network: string; hash: string }>();
  const network = params.network;
  const hash = params.hash;
  const bannerRef = useRef<HTMLDivElement | null>(null);

  const q = useQuery({
    queryKey: ["wasm", network, hash],
    queryFn: () => api.getWasm(network, hash),
  });

  useEffect(() => { window.scrollTo(0, 0); }, []);

  if (q.isLoading) {
    return (
      <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
        <div style={{ maxWidth: 900, display: "grid", gap: "var(--space-5)" }}>
          <div className="card" style={{ padding: "var(--space-6)" }}><Skeleton lines={2} /></div>
          <div className="card" style={{ padding: "var(--space-6)" }}><Skeleton lines={5} /></div>
        </div>
      </main>
    );
  }

  if (q.isError) {
    const err = q.error as ApiError;
    const notFound = err.status === 404 || err.code === "NOT_FOUND";
    return (
      <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
        <div style={{ maxWidth: 760 }}>
          {notFound ? (
            <div className="card" style={{ padding: "var(--space-6)" }}>
              <p style={{ margin: 0, fontWeight: "var(--weight-medium)" }}>We couldn&apos;t find this code fingerprint on {network}.</p>
            </div>
          ) : (
            <ErrorState title="We couldn't load this code fingerprint." body={err.message || "Something went wrong."} onRetry={() => q.refetch()} />
          )}
        </div>
      </main>
    );
  }

  const data = q.data!;
  const { wasm, verdict, checks, contracts } = data;
  const latestFinished = checks.map((c) => c.finishedAt).filter(Boolean).sort().at(-1) ?? verdict.checkedAt;
  const proofChecks = orderMethods(checks.filter((c) => c.method === "SEP58_REBUILD" || c.method === "SEP55_ATTESTATION"));

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ display: "grid", gap: "var(--space-7)", maxWidth: 900 }}>
        <div style={{ display: "grid", gap: "6px" }}>
          <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>Code fingerprint · {network}</p>
          <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Code fingerprint</h1>
          <p className="mono muted" style={{ margin: 0, fontSize: "var(--text-sm)", overflowWrap: "anywhere" }}>{hash}</p>
        </div>

        <div ref={bannerRef}>
          <VerdictBanner level={verdict.level as VerdictLevel} label={verdict.label} reason={verdict.reason} />
        </div>

        <section className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-5)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Facts</h2>
          <FactList items={[
            { label: "Code fingerprint", value: <CopyField value={wasm.hash} display={shortHash(wasm.hash)} label="code fingerprint" /> },
            { label: "Source", value: wasm.sourceRepo ? <span>{wasm.sourceRepo}{wasm.gitCommit ? <span className="muted"> @ <span className="mono">{wasm.gitCommit.slice(0, 7)}</span></span> : null}</span> : <span className="muted">—</span> },
            { label: "Last checked", value: <span className="muted">{timeText(latestFinished)}</span> },
          ]} />
        </section>

        {proofChecks.length > 0 && (
          <section style={{ display: "grid", gap: "var(--space-4)" }}>
            <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Proof</h2>
            <div style={{ display: "grid", gap: "var(--space-3)" }}>
              {proofChecks.map((c) => (
                <ProofRow key={c.id} method={c.method as CheckMethod} status={c.status as CheckStatus} summary={c.summary} details={detailsFromEvidence(c)} />
              ))}
            </div>
          </section>
        )}

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Contracts using this code</h2>
          {contracts.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>No contracts found for this code fingerprint.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--space-2)" }}>
              {contracts.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.network}/${c.id}`} style={{ fontSize: "var(--text-sm)" }}>{c.displayName ?? shortId(c.id)}</Link>
                  <span className="mono muted" style={{ fontSize: "var(--text-xs)", marginLeft: 8 }}>{shortId(c.id)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
