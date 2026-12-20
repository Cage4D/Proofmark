"use client";

import type { Level as VerdictLevel } from "@proofmark/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { VerdictBanner } from "@/components/VerdictBanner";
import { VerdictPill, } from "@/components/VerdictPill";
import { FactList } from "@/components/FactList";
import { CopyField } from "@/components/CopyField";
import { TxLink } from "@/components/TxLink";
import { ProofRow, type CheckMethod, type CheckStatus } from "@/components/ProofRow";
import { Skeleton, ErrorState } from "@/components/States";
import { Toast } from "@/components/Toast";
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
  const map: [string, string][] = [
    ["wasmHash", "Code fingerprint"],
    ["rebuiltHash", "Rebuilt hash"],
    ["sourceRepo", "Source"],
    ["gitCommit", "Commit"],
    ["buildImage", "Build image"],
    ["image", "Build image"],
    ["signerWorkflow", "Signer"],
    ["attestor", "Signer"],
    ["runUrl", "Run link"],
    ["source_sha256", "Source SHA-256"],
  ];
  for (const [k, label] of map) {
    const v = d[k];
    if (typeof v === "string" && v) rows.push({ label, value: v });
  }
  // include any other simple string/number fields not already shown
  for (const [k, v] of Object.entries(d)) {
    if (map.some(([mk]) => mk === k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      rows.push({ label: k, value: String(v) });
    }
  }
  return rows;
}

function orderMethods(checks: Check[]) {
  const order: CheckMethod[] = ["SEP58_REBUILD", "SEP55_ATTESTATION", "META_PARSE", "STELLAR_EXPERT"];
  return [...checks].sort((a, b) => order.indexOf(a.method as CheckMethod) - order.indexOf(b.method as CheckMethod));
}

export function ContractPageClient() {
  const params = useParams<{ network: string; contractId: string }>();
  const network = params.network;
  const contractId = params.contractId;
  const qc = useQueryClient();
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const prevLevel = useRef<string | null>(null);

  const q = useQuery({
    queryKey: ["contract", network, contractId],
    queryFn: () => api.getContract(network, contractId),
    refetchInterval: (query) => {
      const data = query.state.data;
      const pending = data?.checks?.some((c) => c.status === "QUEUED" || c.status === "RUNNING");
      return pending ? 5000 : false;
    },
  });

  useEffect(() => {
    const level = q.data?.verdict.level;
    if (!level) return;
    if (prevLevel.current && prevLevel.current !== level && bannerRef.current) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduce) {
        import("gsap").then(({ default: gsap }) => {
          gsap.fromTo(bannerRef.current, { opacity: 0.6, y: 6 }, { opacity: 1, y: 0, duration: 0.28, ease: "power2.out", clearProps: "transform" });
        });
      }
    }
    prevLevel.current = level;
  }, [q.data?.verdict.level]);

  const verify = useMutation({
    mutationFn: () => api.verifyContract(network, contractId),
    onSuccess: () => {
      setToast({ message: "Checking again…", tone: "info" });
      qc.invalidateQueries({ queryKey: ["contract", network, contractId] });
    },
    onError: (err: unknown) => {
      const e = err as ApiError;
      if (e.status === 429 || e.code === "RATE_LIMITED") {
        setToast({ message: "You've checked this a lot. Try again in a minute.", tone: "error" });
      } else {
        setToast({ message: e.message || "Couldn't start a check.", tone: "error" });
      }
    },
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  if (q.isLoading) {
    return (
      <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
        <div style={{ display: "grid", gap: "var(--space-5)", maxWidth: 900 }}>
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
        <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-4)" }}>
          {notFound ? (
            <div className="card" style={{ padding: "var(--space-6)" }}>
              <p style={{ margin: 0, fontWeight: "var(--weight-medium)" }}>We couldn&apos;t find {contractId} on {network}.</p>
              <p style={{ margin: "8px 0 0", color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Check the name or paste a contract ID (starts with C).</p>
            </div>
          ) : (
            <ErrorState title="We couldn't load this contract." body={err.message || "Something went wrong."} onRetry={() => q.refetch()} />
          )}
        </div>
      </main>
    );
  }

  const data = q.data!;
  const { contract, wasm, verdict, checks } = data;
  const pending = checks.some((c) => c.status === "QUEUED" || c.status === "RUNNING");
  const name = contract.displayName ?? (contract.registry as { name?: string } | null)?.name ?? shortId(contract.id);
  const registryName = (contract.registry as { name?: string } | null)?.name ?? null;
  const registryVersion = (contract.registry as { version?: string } | null)?.version ?? null;
  const unverifiedName = typeof registryName === "string" && registryName.startsWith("unverified/");
  const latestFinished = checks.map((c) => c.finishedAt).filter(Boolean).sort().at(-1) ?? verdict.checkedAt;
  const proofChecks = orderMethods(checks.filter((c) => c.method === "SEP58_REBUILD" || c.method === "SEP55_ATTESTATION"));
  const verdictContractId = process.env.NEXT_PUBLIC_VERDICT_CONTRACT_ID;
  const onchainTxHash = wasm?.onchainTxHash ?? null;
  const badgeUrl = `${process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4010"}/v1/badge/${network}/${contract.id}.svg`;
  const badgeMd = `![Proofmark verification](${badgeUrl})`;

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ display: "grid", gap: "var(--space-7)", maxWidth: 900 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ display: "grid", gap: "6px" }}>
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>Contract · {network}</p>
            <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>{name}</h1>
            <p className="mono muted" style={{ margin: 0, fontSize: "var(--text-sm)", overflowWrap: "anywhere" }}>{contract.id}</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => verify.mutate()} disabled={verify.isPending || pending}>
            {pending ? "Checking…" : "Check again"}
          </button>
        </div>

        <div ref={bannerRef}>
          <VerdictBanner level={verdict.level as VerdictLevel} label={verdict.label} reason={verdict.reason} checking={pending} />
        </div>

        <section className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-5)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Facts</h2>
          <FactList items={[
            {
              label: "Registry name",
              value: registryName ? (
                <span>
                  <span className="mono">{registryName}</span>{registryVersion ? <span className="muted"> {registryVersion}</span> : null}
                  {unverifiedName && <span style={{ display: "block", color: "var(--color-text-muted)", fontSize: "var(--text-xs)", marginTop: 4 }}>Name not reviewed by Registry</span>}
                </span>
              ) : <span className="muted">—</span>,
            },
            { label: "Contract ID", value: <CopyField value={contract.id} display={shortId(contract.id)} label="contract ID" /> },
            { label: "Code fingerprint", value: wasm?.hash ? <CopyField value={wasm.hash} display={shortHash(wasm.hash)} label="code fingerprint" /> : <span className="muted">—</span> },
            {
              label: "Source",
              value: wasm?.sourceRepo ? (
                <span>
                  <a href={wasm.sourceRepo.startsWith("github:") ? `https://github.com/${wasm.sourceRepo.slice("github:".length)}` : wasm.sourceRepo} target="_blank" rel="noreferrer noopener">{wasm.sourceRepo}</a>
                  {wasm.gitCommit ? <span className="muted"> @ <span className="mono">{wasm.gitCommit.slice(0, 7)}</span></span> : null}
                </span>
              ) : <span className="muted">—</span>,
            },
            { label: "Last checked", value: <span className="muted">{timeText(latestFinished)}</span> },
          ]} />
        </section>

        {verdict.level !== "BUILT_IN" && (
          <section style={{ display: "grid", gap: "var(--space-4)" }}>
            <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Proof</h2>
            {pending && <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Rebuilding from source. This usually takes 3 to 6 minutes. You can leave this page.</p>}
            <div style={{ display: "grid", gap: "var(--space-3)" }}>
              {proofChecks.map((c) => (
                <ProofRow key={c.id} method={c.method as CheckMethod} status={c.status as CheckStatus} summary={c.summary} details={detailsFromEvidence(c)} />
              ))}
            </div>
          </section>
        )}

        <section className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>On-chain record</h2>
          {onchainTxHash ? (
            <>
              <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Recorded on Stellar testnet</p>
              <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", alignItems: "center" }}>
                <TxLink hash={onchainTxHash} />
                {verdictContractId && <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>Verdict contract: {shortId(verdictContractId)}</span>}
              </div>
            </>
          ) : (
            <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>No on-chain verdict record yet.</p>
          )}
        </section>

        <section className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Show this in your README</h2>
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Copy this markdown snippet to show this contract&apos;s verification badge.</p>
          <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
            <code className="mono" style={{ fontSize: "var(--text-xs)", padding: "10px 12px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", overflowWrap: "anywhere" }}>{badgeMd}</code>
            <button type="button" className="btn btn-secondary" onClick={async () => { await navigator.clipboard?.writeText(badgeMd); setToast({ message: "Copied", tone: "success" }); }}>Copy</button>
          </div>
        </section>

        {Array.isArray(data.sharedWith) && data.sharedWith.length > 0 && (
          <section style={{ display: "grid", gap: "var(--space-3)" }}>
            <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>Other contracts using this code</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--space-2)" }}>
              {data.sharedWith.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.network}/${c.id}`} style={{ fontSize: "var(--text-sm)" }}>{c.displayName ?? shortId(c.id)}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {toast && <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 20 }}><Toast message={toast.message} tone={toast.tone} /></div>}
    </main>
  );
}
