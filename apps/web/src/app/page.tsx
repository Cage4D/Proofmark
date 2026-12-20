"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { SearchBox } from "@/components/SearchBox";
import { FocusSearchOnLoad } from "@/components/FocusSearchOnLoad";
import { ActivityList } from "@/components/ActivityList";
import { ProofGraphic } from "@/components/ProofGraphic";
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
  const root = useRef<HTMLDivElement | null>(null);

  const activity = useQuery({
    queryKey: ["activity"],
    queryFn: () => api.getActivity(10),
  });

  const demo = useQuery({
    queryKey: ["demo-config"],
    queryFn: () => api.getDemoConfig(),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!root.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    let ctx: { revert: () => void } | undefined;
    import("gsap").then(({ default: gsap }) => {
      ctx = gsap.context(() => {
        gsap.from("[data-reveal='hero']", {
          opacity: 0,
          y: 18,
          duration: 0.7,
          ease: "power2.out",
          stagger: 0.08,
          clearProps: "transform",
        });
        gsap.from("[data-reveal='visual']", {
          opacity: 0,
          y: 24,
          duration: 0.9,
          ease: "power2.out",
          delay: 0.15,
          clearProps: "transform",
        });
        gsap.from("[data-graphic='row']", {
          opacity: 0,
          x: -10,
          duration: 0.45,
          ease: "power2.out",
          stagger: 0.12,
          delay: 0.35,
          clearProps: "transform",
        });
        gsap.from("[data-graphic='lines'] path", {
          opacity: 0,
          duration: 0.5,
          ease: "power2.out",
          stagger: 0.08,
          delay: 0.7,
        });
        gsap.from("[data-graphic='verdict']", {
          opacity: 0,
          scale: 0.96,
          transformOrigin: "center center",
          duration: 0.55,
          ease: "power2.out",
          delay: 0.85,
          clearProps: "transform",
        });
        gsap.from("[data-reveal='section']", {
          opacity: 0,
          y: 16,
          duration: 0.6,
          ease: "power2.out",
          stagger: 0.12,
          delay: 0.25,
          clearProps: "transform",
        });
      }, root);
    });
    return () => ctx?.revert();
  }, []);

  const contracts = (demo.data?.contracts ?? {}) as Record<string, { name?: string; contractId?: string; label?: string }>;
  const examples = demo.data
    ? [
        { label: contracts.real?.name ?? "orbit-vault", q: contracts.real?.name ?? "orbit-vault" },
        { label: contracts.copycat?.label ?? "Orbit Vault (copycat)", q: contracts.copycat?.name ?? "orbit-vault-copycat" },
        { label: "Blend pool factory (testnet)", q: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6" },
      ]
    : FALLBACK_EXAMPLES;

  return (
    <main ref={root} style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6) var(--space-11)" }}>
      <FocusSearchOnLoad />

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "var(--space-9)", alignItems: "center", paddingTop: "var(--space-6)", paddingBottom: "var(--space-9)" }}>
        <div style={{ maxWidth: 700, display: "grid", gap: "var(--space-6)" }}>
          <p data-reveal="hero" style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>
            Proofmark · Stellar testnet
          </p>
          <h1 data-reveal="hero" style={{ fontSize: "clamp(2.2rem, 5vw, 3.5rem)", lineHeight: 1.06, letterSpacing: "-0.03em", fontWeight: "var(--weight-medium)", margin: 0, maxWidth: 760 }}>
            Know what you&apos;re signing.
          </h1>
          <p data-reveal="hero" style={{ color: "var(--color-text-muted)", fontSize: "var(--text-md)", maxWidth: "40rem", margin: 0, lineHeight: "var(--leading-normal)" }}>
            Anyone about to use a Stellar app can see, before signing, whether the contract&apos;s code matches its published source.
          </p>
          <div data-reveal="hero">
            <SearchBox id="site-search" examples={examples} />
          </div>
          <div data-reveal="hero" style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
            <Link className="btn btn-primary" href="/demo">Try the before-you-sign check</Link>
            <Link className="btn btn-secondary" href="/search?q=orbit-vault">See a verified contract</Link>
          </div>
          <div data-reveal="hero" style={{ display: "flex", gap: "var(--space-5)", flexWrap: "wrap", paddingTop: "var(--space-2)" }}>
            {[
              ["Real checks", "Rebuild + GitHub record"],
              ["Before you sign", "Guard inspects the transaction"],
              ["On testnet", "Real contracts, real verdicts"],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "grid", gap: 2 }}>
                <span style={{ fontSize: "var(--text-sm)", color: "var(--color-text)" }}>{k}</span>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div data-reveal="visual" style={{ width: "100%", maxWidth: 560, justifySelf: "center", display: "grid", gap: "var(--space-4)" }}>
          <ProofGraphic />
          <div className="card" style={{ padding: "var(--space-4)", display: "grid", gap: "var(--space-3)", borderColor: "var(--color-border-strong)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)", textTransform: "uppercase", letterSpacing: "var(--tracking-wide)" }}>Guard preview</span>
              <span style={{ color: "var(--color-warning)", fontSize: "var(--text-xs)", fontWeight: "var(--weight-medium)" }}>Warning</span>
            </div>
            <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>1 contract(s) in this transaction have no build proof.</p>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "center", paddingTop: "var(--space-2)", borderTop: "1px solid var(--color-border)" }}>
              <span style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>Orbit Vault (copycat)</span>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--color-warning)", border: "1px dashed var(--color-warning)", padding: "4px 10px", borderRadius: "var(--radius-pill)" }}>Not verified</span>
            </div>
          </div>
        </div>
      </section>

      <section data-reveal="section" style={{ marginTop: "var(--space-6)", display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "baseline", flexWrap: "wrap" }}>
          <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Recent checks</h2>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Live from the verification API</span>
        </div>
        <ActivityList
          loading={activity.isLoading}
          error={activity.isError}
          onRetry={() => activity.refetch()}
          items={activity.data}
        />
      </section>

      <section data-reveal="section" style={{ marginTop: "var(--space-10)", display: "grid", gap: "var(--space-5)", maxWidth: 980 }}>
        <div style={{ display: "grid", gap: "6px" }}>
          <p style={{ color: "var(--color-accent)", fontSize: "var(--text-xs)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>How it works</p>
          <h2 style={{ fontSize: "var(--text-xl)", margin: 0, letterSpacing: "var(--tracking-tight)" }}>Proof before a signature.</h2>
        </div>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {HOW.map((step, i) => (
            <li key={i} className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-3)", minHeight: 160 }}>
              <span style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontFamily: "var(--font-mono-stack)" }}>0{i + 1}</span>
              <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--text-sm)", lineHeight: "var(--leading-normal)", maxWidth: 28 * 16 }}>{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
