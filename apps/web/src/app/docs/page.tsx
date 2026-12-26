import "./docs.css";
import type { Metadata } from "next";
import { BadgeSnippet } from "@/components/BadgeSnippet";
import { CodeBlock } from "@/components/CodeBlock";
import { DeepDiveNav } from "@/components/DeepDiveNav";
import { API_BASE, badgeMarkdown, contractUrl, GITHUB_REPO, GUARD_PACKAGE, GUARD_INSTALL, SITE_ORIGIN, VERDICT_CONTRACT_ID } from "@/lib/links";
import { GUARD_EXAMPLE, REQUIRE_LEVEL_SNIPPET } from "@/lib/snippets";

export const metadata: Metadata = { title: "docs", description: "Check a transaction before signing, or add a Proofmark badge to your README." };

const SECTIONS = [
  { id: "guard", label: "Check before signing" },
  { id: "contract", label: "Check from a contract" },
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
  ["GET", "/v1/badge/{network}/{id}.svg", "The badge for a contract"],
  ["GET", "/v1/health", "Whether the API, its database and Stellar are answering"],
  ["POST", "/v1/guard/inspect", "Check every contract an unsigned transaction touches"],
  ["POST", "/v1/guard/inspections/{id}/submitted", "Report the transaction hash after signing"],
];

const BADGE = badgeMarkdown("testnet", "CONTRACT_ID", SITE_ORIGIN);

export default function DocsPage() {
  return (
    <main className="wrap docs">
      <DeepDiveNav items={SECTIONS} label="Docs" />
      <div className="docs-body">
        <h1>Add the check to your app</h1>

        <section id="guard">
          <h2>Check a transaction before signing</h2>
          <p>
            Wrap your wallet&apos;s signing call with <a href={GUARD_PACKAGE} target="_blank" rel="noreferrer">@proofmark/guard</a>.
            It checks every contract the transaction touches first, and signs second. It has no dependencies and works on testnet and mainnet.
          </p>
          <CodeBlock title="Install" copy code={GUARD_INSTALL} />
          <CodeBlock title="Example" copy code={GUARD_EXAMPLE} />
          <p>
            To draw your own screen, call <code>inspectTransaction</code> instead. It returns the decision, one sentence, every
            contract with its verdict, what the transaction moves, and any payment to an address the call doesn&apos;t name. If a check can&apos;t finish it throws, so a failure never looks like an OK.
          </p>
          <dl className="docs-list">
            <div><dt>OK</dt><dd>Every contract is verified and every payment goes where the call says. Let the person sign.</dd></div>
            <div><dt>WARN</dt><dd>A contract has no build proof, or money goes to an address the call doesn&apos;t name. Make not signing the default.</dd></div>
            <div><dt>BLOCK</dt><dd>A contract doesn&apos;t match its published source. Don&apos;t offer a way to sign.</dd></div>
          </dl>
        </section>

        <section id="contract">
          <h2>Check from your own contract</h2>
          <p>
            Testnet verdicts are kept in a <a href={contractUrl(VERDICT_CONTRACT_ID)} target="_blank" rel="noreferrer">public contract</a>,
            so your contract can refuse to deal with code nobody has verified. A code that doesn&apos;t match its source never passes, whatever level you ask for.
          </p>
          <CodeBlock title="Rust" copy code={REQUIRE_LEVEL_SNIPPET} />
          <p>
            The <a href={`${GITHUB_REPO}/tree/main/examples/refuse-unverified`} target="_blank" rel="noreferrer">full example</a> is
            tested against the exact code of both demo vaults. It pays into the real one and refuses the copycat.
          </p>
        </section>

        <section id="badge">
          <h2>Add a badge to your README</h2>
          <p>Every contract page has this snippet filled in for that contract. Open yours and press Copy.</p>
          <BadgeSnippet verdict="MATCHED" display={BADGE} markdown={BADGE} />
        </section>

        <section id="api">
          <h2>API</h2>
          <p>The base address is <code>{API_BASE}</code>. No key needed. Success returns <code>data</code>; failure returns <code>error</code> with a code and a plain message.</p>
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
