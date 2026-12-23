import { GITHUB_REPO } from "./links";

/** The published proof for our demo vault on Stellar testnet. Every value here is in the README and can be looked up. */
export const ORBIT_VAULT = {
  name: "orbit-vault",
  contractShort: "CD7M…NJYN",
  repo: "Cage4D/Proofmark",
  commit: "5216fb4",
  buildImage: "stellar/stellar-cli:30.1.0",
  codeShort: "e866b14224b24cfe0e39…84f6",
  codeTiny: "e866…84f6",
  workflow: "release-orbit-vault.yml",
  workflowRun: "50688281055",
  workflowRunUrl: `${GITHUB_REPO}/actions/runs/50688281055`,
  verdictContractShort: "CDF3…JVIC",
  verdictTxShort: "tx 5f3d…ea81",
  verdictLedger: "Ledger 6,407,735",
} as const;
