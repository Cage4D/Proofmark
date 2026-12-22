import "./docs.css";
import type { Metadata } from "next";
import { BadgeSnippet } from "@/components/BadgeSnippet";
import { CodeBlock } from "@/components/CodeBlock";
import { DeepDiveNav } from "@/components/DeepDiveNav";
import { GUARD_PACKAGE } from "@/lib/links";
import { GUARD_SNIPPET } from "@/lib/snippets";

export const metadata: Metadata = { title: "docs", description: "Check a transaction before signing, or add a Proofmark badge to your README." };

const SECTIONS = [
  { id: "guard", label: "Check before signing" },
  { id: "badge", label: "Add a badge" },
  { id: "api", label: "API" },
  { id: "proof", label: "Get full proof" },
];

const ENDPOINTS: [method: string, path: string, what: string][] = [
  ["GET", "/v1/lookup?q=", "Find a contract by Registry name, contract ID or code fingerprint"],
  ["GET", "/v1/contracts/{network}/{id}", "Verdict, checks and proof for a contract"],
  ["POST", "/v1/contracts/{network}/{id}/verify", "Run the checks again"],
  ["GET", "/v1/wasm/{network}/{hash}", "Verdict for a code fingerprint, and the contracts using it"],
  ["GET", "/v1/activity", "Recent checks and Guard decisions"],
  ["POST", "/v1/guard/inspect", "Check every contract an unsigned transaction touches"],
  ["POST", "/v1/guard/inspections/{id}/submitted", "Report the transaction hash after signing"],
];

const BADGE = "[![Proofmark](https://YOUR_PROOFMARK_API/v1/badge/testnet/CONTRACT_ID.svg)](https://YOUR_PROOFMARK_SITE/c/testnet/CONTRACT_ID)";

export default function DocsPage() {
  return (
    <main className="wrap docs">
      <DeepDiveNav items={SECTIONS} label="Docs" />
      <div className="docs-body">
        <h1>Add the check to your app</h1>

        <section id="guard">
          <h2>Check a transaction before signing</h2>
          <p>
            Pass the unsigned transaction to <a href={GUARD_PACKAGE} target="_blank" rel="noreferrer">@proofmark/guard</a> before
            you open the wallet. You get back one decision, one sentence, and every contract the transaction touches.
          </p>
          <p>It isn&apos;t on npm yet. For now, copy the <code>packages/guard</code> folder from our repo into your workspace.</p>
          <CodeBlock title="Example" copy code={GUARD_SNIPPET} />
          <dl className="docs-list">
            <div><dt>OK</dt><dd>Every contract is verified. Let the person sign.</dd></div>
            <div><dt>WARN</dt><dd>At least one contract has no build proof. Make not signing the default.</dd></div>
            <div><dt>BLOCK</dt><dd>A contract doesn&apos;t match its published source. Don&apos;t offer a way to sign.</dd></div>
          </dl>
        </section>

        <section id="badge">
          <h2>Add a badge to your README</h2>
          <p>Every contract page has this snippet filled in for that contract. Open yours and press Copy.</p>
          <BadgeSnippet verdict="MATCHED" display={BADGE} markdown={BADGE} />
        </section>

        <section id="api">
          <h2>API</h2>
          <p>Public, read-only or rate-limited, no key. Success returns <code>data</code>; failure returns <code>error</code> with a code and a plain message.</p>
          <dl className="docs-list docs-list--api">
            {ENDPOINTS.map(([method, path, what]) => <div key={path}><dt>{method} {path}</dt><dd>{what}</dd></div>)}
          </dl>
        </section>

        <section id="proof">
          <h2>Get full proof for your own contract</h2>
          <ol className="docs-steps">
            <li>Publish the source in a public GitHub repo and tag a release.</li>
            <li>In a GitHub workflow, build inside a pinned Stellar image and record the repo, the image and the source archive&apos;s fingerprint in the contract&apos;s metadata.</li>
            <li>In the same workflow, have GitHub sign a build record for the file you built.</li>
            <li>Deploy that exact file to testnet, then look your contract up here and press Check again.</li>
          </ol>
        </section>
      </div>
    </main>
  );
}
