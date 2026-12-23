import "./deep-dive.css";
import type { ReactNode } from "react";
import { DeepDiveNav, Steps } from "./DeepDiveNav";
import { RebuildReplay } from "./RebuildReplay";
import { ORBIT_VAULT } from "@/lib/orbit-vault";

const PANELS = [
  { id: "rebuilt", label: "Rebuilt from source" },
  { id: "github", label: "Built by GitHub" },
  { id: "recorded", label: "Recorded on Stellar" },
  { id: "guard", label: "Checked before you sign" },
];

function Panel({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <section className="panel" id={id}>
      <h3>{title} <em>{text}</em></h3>
      {children}
    </section>
  );
}

function RecordLine({ label, value }: { label: string; value: ReactNode }) {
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

/** How a verdict is made, on the ice band. The panels show the published proof of our own demo vault. */
export function DeepDive() {
  return (
    <>
      <Steps steps={HOW_STEPS} />
      <div className="dive">
        <DeepDiveNav items={PANELS} label="How a verdict is made" />
        <div className="dive-panels">
          <Panel id="rebuilt" title="Rebuilt from source." text="We build the contract again from its published source, then compare the result with the code on Stellar.">
            <RebuildReplay
              title={`rebuild: ${ORBIT_VAULT.name}`}
              steps={["fetch and hash-check source.tar.gz", `use build image ${ORBIT_VAULT.buildImage}`, "stellar contract build --locked"]}
              result="matched"
              rebuilt={ORBIT_VAULT.codeShort}
              onchain={ORBIT_VAULT.codeShort}
            />
            <p className="dive-sample">Real values from our demo vault on testnet, here and in the next two panels.</p>
          </Panel>

          <Panel id="github" title="Built by GitHub." text="GitHub signs a record saying this exact code came from this repo and commit. We check that the record names this exact code. We don't check the signature itself yet.">
            <div className="pm-board record">
              <div className="record-doc">
                <p className="record-top"><i aria-hidden="true" />GitHub build record <span className="record-ok">Signed record found</span></p>
                <dl>
                  <RecordLine label="Repo" value={ORBIT_VAULT.repo} />
                  <RecordLine label="Commit" value={ORBIT_VAULT.commit} />
                  <RecordLine label="Workflow" value={ORBIT_VAULT.workflow} />
                  <RecordLine label="Code fingerprint" value={ORBIT_VAULT.codeTiny} />
                  <RecordLine label="Run" value={<a href={ORBIT_VAULT.workflowRunUrl} target="_blank" rel="noreferrer">{ORBIT_VAULT.workflowRun}</a>} />
                </dl>
              </div>
              <p className="record-why">
                <b>Why both checks?</b> A signed record proves a build ran from the repo. A rebuild proves the code you see
                matches. Together they tie the code on Stellar to a public repo.
              </p>
            </div>
          </Panel>

          <Panel id="recorded" title="Recorded on Stellar." text="Testnet verdicts are written to a public contract, so a wallet can read them without asking us.">
            <div className="pm-board">
              <ol className="chain">
                <ChainStep label="Contract" lines={[ORBIT_VAULT.name, ORBIT_VAULT.contractShort]} />
                <ChainStep label="Proof" lines={["Rebuilt and matched", "Signed GitHub record"]} />
                <ChainStep label="Verdict contract" lines={["record()", ORBIT_VAULT.verdictContractShort]} />
                <ChainStep label="Recorded on Stellar testnet" lines={[ORBIT_VAULT.verdictTxShort, ORBIT_VAULT.verdictLedger]} />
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
