import "./deep-dive.css";
import type { ReactNode } from "react";
import { DeepDiveNav, Steps } from "./DeepDiveNav";
import { RebuildTerminal } from "./RebuildTerminal";

const PANELS = [
  { id: "rebuilt", label: "Rebuilt from source" },
  { id: "github", label: "Built by GitHub" },
  { id: "recorded", label: "Recorded on Stellar" },
  { id: "guard", label: "Checked before you sign" },
];

const HASH = "9d4e2b17c0a85f6e3b1d…a4f0";

function Panel({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <section className="panel" id={id}>
      <h3>{title} <em>{text}</em></h3>
      {children}
    </section>
  );
}

function RecordLine({ label, value }: { label: string; value: string }) {
  return <div className="record-line"><dt>{label}</dt><dd>{value}</dd></div>;
}

function ChainStep({ label, lines }: { label: string; lines: [string, string] }) {
  return <li><small>{label}</small>{lines[0]}<br />{lines[1]}</li>;
}

export const HOW_STEPS = [
  "We find the code a contract runs.",
  "We check it against its published source: we rebuild it, and we check GitHub's signed build record.",
  "Wallets and apps show you the result before you sign.",
];

/** How a verdict is made, on the ice band. The values inside the panels are an example, and say so. */
export function DeepDive() {
  return (
    <>
      <Steps steps={HOW_STEPS} />
      <div className="dive">
        <DeepDiveNav items={PANELS} label="How a verdict is made" />
        <div className="dive-panels">
          <Panel id="rebuilt" title="Rebuilt from source." text="We build the contract again from its repo and commit, then compare the result with the code on Stellar.">
            <RebuildTerminal
              title="rebuild: orbit-vault @ 8f3c1a2"
              duration="2m 41s"
              steps={["fetch github.com/cage4d/orbit-vault @ 8f3c1a2", "use build image stellar/cli:30.0.1", "build contracts/orbit-vault"]}
              result="matched"
              rebuilt={HASH}
              onchain={HASH}
            />
            <p className="dive-sample">Sample values, here and in the panels below.</p>
          </Panel>

          <Panel id="github" title="Built by GitHub." text="GitHub signs a record saying this exact code came from this repo and commit. We check the signature and the code.">
            <div className="pm-board record">
              <div className="record-doc">
                <p className="record-top"><i aria-hidden="true" />GitHub build record <span className="record-ok">Signed record found</span></p>
                <dl>
                  <RecordLine label="Repo" value="cage4d/orbit-vault" />
                  <RecordLine label="Commit" value="8f3c1a2" />
                  <RecordLine label="Workflow" value="release-orbit-vault.yml" />
                  <RecordLine label="Code fingerprint" value="9d4e…a4f0" />
                  <RecordLine label="Signed" value="18 Dec 2026, 14:02 UTC" />
                </dl>
              </div>
              <p className="record-why">
                <b>Why both checks?</b> A signed record proves a build ran from the repo. A rebuild proves the code you see
                matches. Together they leave nothing to take on trust.
              </p>
            </div>
          </Panel>

          <Panel id="recorded" title="Recorded on Stellar." text="Every verdict is written to a public contract, so a wallet can read it without asking us.">
            <div className="pm-board">
              <ol className="chain">
                <ChainStep label="Contract" lines={["orbit-vault", "CAOR…7VQX"]} />
                <ChainStep label="Proof" lines={["Rebuilt and matched", "Signed GitHub record"]} />
                <ChainStep label="Verdict contract" lines={["record()", "CB3V…PRMK"]} />
                <ChainStep label="Recorded on Stellar testnet" lines={["tx a91f…0e03", "Ledger 1,482,906"]} />
              </ol>
            </div>
          </Panel>

          <Panel id="guard" title="Checked before you sign." text="The Guard simulates the transaction, lists every contract it will touch, and reads each verdict.">
            <div className="pm-board flow">
              <div className="flow-box"><small>Transaction</small>Deposit 10 USDC<br />into Orbit Vault (copycat)</div>
              <i className="flow-arrow" aria-hidden="true" />
              <div className="flow-box">
                <small>Contracts it touches</small>
                <ul>
                  <li><span><i className="dot dot--none" aria-hidden="true" />Orbit Vault (copycat)</span><span>No proof</span></li>
                  <li><span><i className="dot dot--builtin" aria-hidden="true" />USDC</span><span>Built into Stellar</span></li>
                  <li><span><i className="dot dot--verified" aria-hidden="true" />orbit-token</span><span>Verified</span></li>
                </ul>
              </div>
              <i className="flow-arrow" aria-hidden="true" />
              <div className="flow-decide">Decision<b>Don&apos;t sign</b>One contract has no build proof.</div>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
