"use client";

import { VerdictPill } from "@/components/VerdictPill";
import { VerdictBanner } from "@/components/VerdictBanner";
import { SearchBox } from "@/components/SearchBox";
import { FactList } from "@/components/FactList";
import { CopyField } from "@/components/CopyField";
import { TxLink } from "@/components/TxLink";
import { ProofRow } from "@/components/ProofRow";
import { ActivityList } from "@/components/ActivityList";
import { GuardPanel } from "@/components/Guard";
import { AccountCard, VaultCard } from "@/components/DemoCards";
import { Toast } from "@/components/Toast";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section style={{ display: "grid", gap: "var(--space-5)", padding: "var(--space-8) 0", borderBottom: "1px solid var(--color-border)" }}>
      <div style={{ display: "grid", gap: "6px" }}>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: "var(--weight-medium)" }}>{title}</h2>
        {note && <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)", textTransform: "uppercase", letterSpacing: "var(--tracking-wide)", marginBottom: 8 }}>{children}</p>;
}

const sampleHash = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6";
const sampleTx = "7f9c2a1b3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789ab";
const sampleContract = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export default function DesignLabPage() {
  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-9) var(--space-6) var(--space-11)" }}>
      <div style={{ display: "grid", gap: "var(--space-4)", padding: "var(--space-8) 0", borderBottom: "1px solid var(--color-border)" }}>
        <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase" }}>Proofmark</p>
        <h1 style={{ fontSize: "var(--text-3xl)", fontWeight: "var(--weight-medium)", lineHeight: 1.1, letterSpacing: "-0.02em" }}>Design lab</h1>
        <p style={{ color: "var(--color-text-muted)", maxWidth: "42rem", fontSize: "var(--text-md)", lineHeight: "var(--leading-normal)" }}>
          Every core component and state, rendered against the current tokens. Change tokens in <code className="mono" style={{ fontSize: "0.95em" }}>apps/web/src/styles/tokens.css</code>.
        </p>
      </div>

      <Section title="Token swatches" note="Color, type, and spacing from the single source of truth.">
        <div style={{ display: "grid", gap: "var(--space-6)" }}>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
            {[
              ["bg", "var(--color-bg)"], ["surface", "var(--color-surface)"], ["raised", "var(--color-surface-raised)"],
              ["accent", "var(--color-accent)"], ["verified", "var(--color-verified)"], ["warning", "var(--color-warning)"],
              ["danger", "var(--color-danger)"], ["info", "var(--color-info)"], ["muted", "var(--neutral-400)"],
            ].map(([name, value]) => (
              <div key={name} style={{ display: "grid", gap: 6, justifyItems: "start" }}>
                <div style={{ width: 56, height: 56, borderRadius: "var(--radius-md)", background: value, border: "1px solid var(--color-border-strong)" }} />
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>{name}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gap: "var(--space-2)" }}>
            <p style={{ fontSize: "var(--text-3xl)", lineHeight: 1.1, letterSpacing: "-0.02em", fontWeight: "var(--weight-medium)" }}>Know what you're signing.</p>
            <p style={{ fontSize: "var(--text-md)", color: "var(--color-text-muted)", maxWidth: "40rem" }}>Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.</p>
            <p className="mono" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC</p>
          </div>
        </div>
      </Section>

      <Section title="Verdict pills" note="All 5 levels. Icon + label + color (never color alone).">
        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
          <VerdictPill level="MATCHED" />
          <VerdictPill level="ATTESTED" />
          <VerdictPill level="BUILT_IN" />
          <VerdictPill level="NONE" />
          <VerdictPill level="MISMATCH" />
        </div>
      </Section>

      <Section title="Verdict banners" note="Label + reason sentence. Checking state included.">
        <div style={{ display: "grid", gap: "var(--space-4)" }}>
          <VerdictBanner level="MATCHED" reason="We rebuilt this from github:proofmark/orbit-vault at 9f2c1ab and got identical code." />
          <VerdictBanner level="ATTESTED" reason="GitHub signed a record that this exact code was built from github:proofmark/orbit-vault at 9f2c1ab." />
          <VerdictBanner level="BUILT_IN" reason="This is Stellar's built-in token contract. It has no custom code." />
          <VerdictBanner level="NONE" reason="No build proof found for this code." />
          <VerdictBanner level="MISMATCH" reason="The published source builds different code from what is on-chain." />
          <VerdictBanner level="NONE" reason="No build proof found for this code." checking />
        </div>
      </Section>

      <Section title="Search box" note="Idle, with value, and error states.">
        <div style={{ display: "grid", gap: "var(--space-6)", maxWidth: 760 }}>
          <div><Label>Idle</Label><SearchBox examples={[{ label: "orbit-vault", q: "orbit-vault" }, { label: "Orbit Vault (copycat)", q: "copycat" }, { label: "Blend pool factory (testnet)", q: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6" }]} /></div>
          <div><Label>With value</Label><SearchBox defaultValue="orbit-vault" /></div>
          <div><Label>Error</Label><SearchBox defaultValue="???" error="That doesn't look like a Registry name, contract ID or code fingerprint." /></div>
        </div>
      </Section>

      <Section title="Facts, copy, tx link">
        <div className="card" style={{ padding: "var(--space-6)", maxWidth: 760 }}>
          <FactList items={[
            { label: "Contract ID", value: <CopyField value={sampleContract} display={`${sampleContract.slice(0, 8)}…${sampleContract.slice(-8)}`} label="contract ID" /> },
            { label: "Code fingerprint", value: <CopyField value={sampleHash} display={`${sampleHash.slice(0, 10)}…${sampleHash.slice(-8)}`} label="code fingerprint" /> },
            { label: "Source", value: <a href="https://github.com/proofmark/orbit-vault">github:proofmark/orbit-vault</a> },
            { label: "On-chain record", value: <TxLink hash={sampleTx} /> },
          ]} />
        </div>
      </Section>

      <Section title="Proof rows" note="Method/status variants with expandable details.">
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <ProofRow method="SEP58_REBUILD" status="PASSED" summary="We rebuilt this from github:proofmark/orbit-vault at 9f2c1ab and got identical code." details={[{ label: "Build image", value: "docker.io/stellar/stellar-cli@sha256:abc123" }, { label: "Source SHA-256", value: sampleHash }, { label: "Rebuilt hash", value: sampleHash }]} />
          <ProofRow method="SEP55_ATTESTATION" status="PASSED" summary="GitHub signed a record that this exact code was built from github:proofmark/orbit-vault at 9f2c1ab." details={[{ label: "Signer", value: "https://github.com/proofmark/orbit-vault/.github/workflows/release.yml@refs/tags/v1.0.0" }, { label: "Commit", value: "9f2c1ab" }]} />
          <ProofRow method="SEP58_REBUILD" status="RUNNING" summary="Rebuilding from source. This usually takes 3 to 6 minutes. You can leave this page." />
          <ProofRow method="SEP55_ATTESTATION" status="NOT_APPLICABLE" summary="No source repository was declared in this contract's metadata." />
          <ProofRow method="SEP58_REBUILD" status="FAILED" summary="The published source builds different code from what is on-chain." />
          <ProofRow method="SEP55_ATTESTATION" status="ERROR" summary="GitHub is rate-limiting us. We'll retry." />
        </div>
      </Section>

      <Section title="Activity list" note="List, loading, empty, error states.">
        <div style={{ display: "grid", gap: "var(--space-6)" }}>
          <div><Label>Success</Label>
            <ActivityList items={[
              { type: "check", at: new Date(Date.now()-2*60000).toISOString(), network: "testnet", contractId: sampleContract, displayName: "orbit-vault", level: "MATCHED" },
              { type: "check", at: new Date(Date.now()-8*60000).toISOString(), network: "testnet", contractId: "CCOPYCAT00000000000000000000000000000000000000000000000000000", displayName: "orbit-vault-copycat", level: "NONE" },
              { type: "guard", at: new Date(Date.now()-10*60000).toISOString(), network: "testnet", decision: "WARN", contractCount: 2, txHash: null },
              { type: "guard", at: new Date(Date.now()-12*60000).toISOString(), network: "testnet", decision: "OK", contractCount: 2, txHash: sampleTx },
            ]} />
          </div>
          <div><Label>Loading</Label><ActivityList loading /></div>
          <div><Label>Empty</Label><ActivityList items={[]} /></div>
          <div><Label>Error</Label><ActivityList error onRetry={() => {}} /></div>
        </div>
      </Section>

      <Section title="Guard panel" note="OK, WARN, BLOCK, inspecting, failed.">
        <div style={{ display: "grid", gap: "var(--space-6)" }}>
          <div><Label>OK</Label>
            <GuardPanel state="ready" decision="OK" summary="Every contract this transaction touches is verified." contracts={[
              { contractId: sampleContract, demoLabel: "Orbit Vault", level: "MATCHED", label: "Verified: rebuilt and matched", reason: "We rebuilt this from github:proofmark/orbit-vault at 9f2c1ab and got identical code." },
              { contractId: "CB64D3G7SM2RTH6JSGG34DDTFTQ5CFDKVDZJZSODMCX4NJ2HV2KN7OHT", name: "Demo USDC", level: "BUILT_IN", label: "Built into Stellar", reason: "This is Stellar's built-in token contract. It has no custom code.", isBuiltIn: true },
            ]} />
          </div>
          <div><Label>WARN (unchecked)</Label>
            <GuardPanel state="ready" decision="WARN" summary="1 contract(s) in this transaction have no build proof." contracts={[
              { contractId: "CCOPYCAT00000000000000000000000000000000000000000000000000000", demoLabel: "Orbit Vault (copycat, for the demo)", level: "NONE", label: "Not verified", reason: "No build proof found for this code." },
              { contractId: "CB64D3G7SM2RTH6JSGG34DDTFTQ5CFDKVDZJZSODMCX4NJ2HV2KN7OHT", name: "Demo USDC", level: "BUILT_IN", label: "Built into Stellar", reason: "This is Stellar's built-in token contract. It has no custom code.", isBuiltIn: true },
            ]} checkboxChecked={false} />
          </div>
          <div><Label>WARN (checked)</Label>
            <GuardPanel state="ready" decision="WARN" summary="1 contract(s) in this transaction have no build proof." contracts={[
              { contractId: "CCOPYCAT00000000000000000000000000000000000000000000000000000", demoLabel: "Orbit Vault (copycat, for the demo)", level: "NONE", label: "Not verified", reason: "No build proof found for this code." },
            ]} checkboxChecked />
          </div>
          <div><Label>BLOCK</Label>
            <GuardPanel state="ready" decision="BLOCK" summary="A contract in this transaction does not match its published source." contracts={[
              { contractId: "CMISMATCH0000000000000000000000000000000000000000000000000000", name: "Suspicious contract", level: "MISMATCH", label: "Does not match its source", reason: "The published source builds different code from what is on-chain." },
            ]} />
          </div>
          <div><Label>Inspecting</Label><GuardPanel state="inspecting" /></div>
          <div><Label>Failed</Label><GuardPanel state="failed" error="Stellar testnet isn't answering right now. Try again in a minute." /></div>
        </div>
      </Section>

      <Section title="Demo account & vault cards">
        <div style={{ display: "grid", gap: "var(--space-6)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-4)" }}>
            <AccountCard status="setting-up" step="Getting test XLM…" />
            <AccountCard status="ready" address="GDRC…K7Q2" usdc="100.00" xlm="9,999.99" />
            <AccountCard status="failed" step="getting test XLM" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-4)" }}>
            <VaultCard title="Orbit Vault" vaultBalance="0.00" />
            <VaultCard title="Orbit Vault (copycat, for the demo)" note="Same app, different contract code." vaultBalance="0.00" />
            <VaultCard title="Orbit Vault" vaultBalance="10.00" busy />
            <VaultCard title="Orbit Vault" vaultBalance="0.00" disabled />
          </div>
        </div>
      </Section>

      <Section title="Toasts / feedback">
        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
          <Toast tone="success" message="Deposited 10 USDC" txHash={sampleTx} />
          <Toast tone="info" message="Not signed. Nothing left your account." />
          <Toast tone="error" message="We couldn't check this transaction." />
          <Toast tone="success" message="Copied" />
        </div>
      </Section>

      <Section title="Buttons & states" note="Primary/secondary/ghost/danger. No hover shadows.">
        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn-primary">Continue to sign</button>
          <button type="button" className="btn btn-secondary">Check again</button>
          <button type="button" className="btn btn-ghost">Cancel</button>
          <button type="button" className="btn btn-danger">Don't sign</button>
          <button type="button" className="btn btn-primary" disabled>Sending…</button>
          <button type="button" className="btn btn-secondary" disabled>Disabled</button>
        </div>
      </Section>

      <Section title="Empty / error / skeleton">
        <div style={{ display: "grid", gap: "var(--space-4)", maxWidth: 760 }}>
          <EmptyState title="No checks yet" body="No checks yet. Try one of the examples above." />
          <ErrorState title="Recent checks didn't load." body="Something went wrong while loading recent activity." onRetry={() => {}} />
          <div className="card" style={{ padding: "var(--space-6)" }}><Label>Skeleton</Label><Skeleton lines={5} /></div>
        </div>
      </Section>
    </main>
  );
}
