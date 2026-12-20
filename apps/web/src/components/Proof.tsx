import "./proof.css";
import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import type { ReactNode } from "react";
import type { Check, ContractInfo, WasmInfo } from "@proofmark/shared";
import { CopyField } from "./CopyButton";
import { Pill } from "./VerdictPill";
import { shortHash, shortId } from "@/lib/format";
import { VERDICT_CONTRACT_ID, contractUrl, repoUrl, txUrl } from "@/lib/links";
import { PROOFS, findProof, isRunning, proofDetails, type ProofMethod } from "@/lib/proof";

const METHODS: ProofMethod[] = ["SEP58_REBUILD", "SEP55_ATTESTATION"];

const Out = ({ href, label, children }: { href: string; label?: string; children: ReactNode }) =>
  <a href={href} target="_blank" rel="noreferrer" aria-label={label}>{children}</a>;

/** Server and browser may disagree on locale, so times are spelled out in UTC. */
function utc(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return `${date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
}

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return <div><dt>{label}</dt><dd>{children}</dd>{note && <dd className="facts-note">{note}</dd>}</div>;
}

function ProofFact({ method, checks }: { method: ProofMethod; checks: Check[] }) {
  const { title, outcome } = PROOFS[method];
  const check = findProof(checks, method);
  const { tone, text } = outcome[check?.status ?? "NOT_APPLICABLE"];
  const rebuilding = method === "SEP58_REBUILD" && check && isRunning(check);
  return (
    <Fact
      label={title}
      note={rebuilding ? "Rebuilding from source. This usually takes 3 to 6 minutes. You can leave this page." : check?.status === "ERROR" ? check.summary : undefined}
    >
      <Pill tone={tone}>{text}</Pill>
    </Fact>
  );
}

export function ProofFacts({ wasm, checks, checkedAt, contractId, builtIn }: {
  wasm: WasmInfo | null;
  checks: Check[];
  checkedAt: string;
  contractId?: string;
  builtIn?: boolean;
}) {
  const repo = wasm?.sourceRepo ? repoUrl(wasm.sourceRepo) : null;
  const repoName = wasm?.sourceRepo?.replace(/^github:|^https:\/\/github\.com\//, "");
  return (
    <dl className="facts" aria-live="polite">
      {!builtIn && METHODS.map((m) => <ProofFact key={m} method={m} checks={checks} />)}
      {repoName && <Fact label="Repo">{repo ? <Out href={repo}>{repoName}</Out> : repoName}</Fact>}
      {wasm?.gitCommit && (
        <Fact label="Commit">
          <span className="mono">{repo ? <Out href={`${repo}/commit/${wasm.gitCommit}`}>{wasm.gitCommit.slice(0, 7)}</Out> : wasm.gitCommit.slice(0, 7)}</span>
        </Fact>
      )}
      {contractId && <Fact label="Contract ID"><span className="mono"><CopyField value={contractId} display={shortId(contractId)} label="contract ID" /></span></Fact>}
      {wasm && <Fact label="Code fingerprint"><span className="mono"><CopyField value={wasm.hash} display={shortHash(wasm.hash)} label="code fingerprint" /></span></Fact>}
      <Fact label="Last checked"><time dateTime={checkedAt}>{utc(checkedAt)}</time></Fact>
    </dl>
  );
}

export function ProofFactsLoading() {
  return <div className="facts" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i}><i className="sk sk--name" /></div>)}</div>;
}

export function ProofDetails({ wasm, checks }: { wasm: WasmInfo | null; checks: Check[] }) {
  const rows = proofDetails(
    ...METHODS.map((m) => findProof(checks, m)?.details),
    { wasmHash: wasm?.hash },
    wasm?.build,
    wasm?.attestation,
  );
  // The on-chain fingerprint alone proves nothing and is already in the facts.
  if (rows.length < 2) return null;
  return (
    <details className="proof-details">
      <summary><IconChevronRight size={18} stroke={1.5} aria-hidden="true" />Show proof details</summary>
      <dl>
        {rows.map(({ label, value }) => (
          <div key={label}><dt>{label}</dt><dd>{value.startsWith("https://") ? <Out href={value}>{value}</Out> : value}</dd></div>
        ))}
      </dl>
    </details>
  );
}

export function OnChainRecord({ txHash }: { txHash?: string | null }) {
  if (!txHash) return null;
  return (
    <section className="onchain">
      <div>
        <h2>Recorded on Stellar testnet</h2>
        {VERDICT_CONTRACT_ID && <p>Verdict contract <span className="mono"><Out href={contractUrl(VERDICT_CONTRACT_ID)}>{shortId(VERDICT_CONTRACT_ID)}</Out></span></p>}
      </div>
      <span className="mono"><Out href={txUrl(txHash)} label="View transaction on Stellar Expert">{shortId(txHash)} ↗</Out></span>
    </section>
  );
}

export function ContractList({ title, contracts }: { title: string; contracts: ContractInfo[] }) {
  return (
    <section>
      <h2>{title}</h2>
      <ul className="pm-list">
        {contracts.map((c) => (
          <li key={c.id} className="shared-row">
            <Link href={`/c/${c.network}/${c.id}`}>{c.displayName ?? shortId(c.id)}</Link>
            <span>{c.displayName ? shortId(c.id) : "no Registry name"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
