"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SearchBox } from "@/components/SearchBox";
import { FocusSearchOnLoad } from "@/components/FocusSearchOnLoad";
import { ActivityList } from "@/components/ActivityList";
import { api } from "@/lib/api";

const HOW = [
  "We find the code a contract runs.",
  "We check it against its published source: we rebuild it, and we check GitHub's signed build record.",
  "Wallets and apps show you the result before you sign.",
];

const FALLBACK_EXAMPLES = [
  { label: "orbit-vault", q: "orbit-vault" },
  { label: "Orbit Vault (copycat)", q: "orbit-vault-copycat" },
  { label: "Blend pool factory (testnet)", q: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6" },
];

export default function Home() {
  const activity = useQuery({
    queryKey: ["activity"],
    queryFn: () => api.getActivity(10),
  });

  const demo = useQuery({
    queryKey: ["demo-config"],
    queryFn: () => api.getDemoConfig(),
    staleTime: 60_000,
  });

  const contracts = (demo.data?.contracts ?? {}) as Record<string, { name?: string; contractId?: string; label?: string }>;
  const examples = demo.data
    ? [
        { label: contracts.real?.name ?? "orbit-vault", q: contracts.real?.name ?? "orbit-vault" },
        { label: contracts.copycat?.label ?? "Orbit Vault (copycat)", q: contracts.copycat?.name ?? "orbit-vault-copycat" },
        { label: "Blend pool factory (testnet)", q: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6" },
      ]
    : FALLBACK_EXAMPLES;

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <FocusSearchOnLoad />
      <div style={{ maxWidth: 760, display: "grid", gap: "var(--space-6)" }}>
        <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase" }}>
          Proofmark
        </p>
        <h1 style={{ fontSize: "var(--text-3xl)", lineHeight: 1.1, letterSpacing: "-0.02em", fontWeight: "var(--weight-medium)", margin: 0 }}>
          Know what you&apos;re signing.
        </h1>
        <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-md)", maxWidth: "42rem", margin: 0 }}>
          Anyone about to use a Stellar app can see, before signing, whether the contract&apos;s code matches its published source.
        </p>
        <SearchBox id="site-search" examples={examples} />
        <div>
          <Link className="btn btn-primary" href="/demo">Try the before-you-sign check</Link>
        </div>
      </div>

      <section style={{ marginTop: "var(--space-10)", display: "grid", gap: "var(--space-4)" }}>
        <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Recent checks</h2>
        <ActivityList
          loading={activity.isLoading}
          error={activity.isError}
          onRetry={() => activity.refetch()}
          items={activity.data}
        />
      </section>

      <section style={{ marginTop: "var(--space-10)", display: "grid", gap: "var(--space-5)", maxWidth: 900 }}>
        <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>How it works</h2>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {HOW.map((step, i) => (
            <li key={i} className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "var(--space-3)" }}>
              <span style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontFamily: "var(--font-mono-stack)" }}>0{i + 1}</span>
              <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)", lineHeight: "var(--leading-normal)" }}>{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
