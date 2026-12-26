import "./how.css";
import type { Metadata } from "next";
import { DeepDive } from "@/components/DeepDive";
import { GITHUB_REPO } from "@/lib/links";
import { VERDICTS, type VerdictState } from "@/lib/verdict";

export const metadata: Metadata = {
  title: "how we verify",
  description: "What each Proofmark verdict proves, what it doesn't, and how we reach it.",
};

const LEVELS: { state: VerdictState; proves: string; limits: string }[] = [
  {
    state: "MATCHED",
    proves: "We built the contract again from its published source and got exactly the code that is on Stellar.",
    limits: "That the code is safe, audited or does what you want.",
  },
  {
    state: "ATTESTED",
    proves: "GitHub signed a record that a workflow in a specific repo, at a specific commit, produced this exact code. We check the signature, the code and the repo.",
    limits: "What the workflow did to produce it, that we could rebuild it ourselves, or that the code is safe.",
  },
  {
    state: "BUILT_IN",
    proves: "This is Stellar's built-in token contract. It has no custom code.",
    limits: "That the token itself, or whoever issued it, can be trusted.",
  },
  {
    state: "NONE",
    proves: "We found no build proof for this code.",
    limits: "That something is wrong. Most contracts can't prove their code yet, and honest ones look the same from here.",
  },
  {
    state: "MISMATCH",
    proves: "The published source builds different code from what is on-chain.",
    limits: "Why they differ. Treat the published source as if it were for another contract.",
  },
];

/** What was already there, checked on 26 Dec 2026, and what it leaves open. */
const ALTERNATIVES: { name: string; does: string; gap: string }[] = [
  {
    name: "Wallet screens",
    does: "Usually show the contract's ID and the function you are calling.",
    gap: "Whether the code behind that ID is the code its authors published, or which other contracts the call reaches.",
  },
  {
    name: "Stellar Expert",
    does: "Shows on a contract's page when its source has been validated. We read that too, as an extra signal.",
    gap: "You have to go and look, one contract at a time, before you sign.",
  },
  {
    name: "Sorofy",
    does: "Rebuilds contracts, records verdicts from several staked verifiers on-chain, and has a gate that blocks a deposit into unverified code before you sign.",
    gap: "The gate checks the one contract you are depositing into, not the others the call reaches.",
  },
  {
    name: "Soroban Verifier (57Blocks)",
    does: "Rebuilds one contract from its source, publishes the result and offers a TypeScript SDK. We rebuild too, for our strongest verdict.",
    gap: "You ask it about a contract, not about a transaction you are about to sign.",
  },
  {
    name: "Threat scanners, such as Blockaid",
    does: "Look for transactions and addresses that behave like scams, inside wallets such as Freighter and Lobstr.",
    gap: "Whether each contract runs its published source.",
  },
];

const NOTES: [string, string][] = [
  ["Rebuild (SEP-58).", "The contract names its build image, its source archive and that archive's fingerprint. We run the same build in the pinned Stellar CLI image with our own rebuild runner (scripts/rebuild.ts) and compare the result with the code on-chain."],
  ["GitHub record (SEP-55).", "The standard asks a verifier to read the record and check that the hash and repository match. We also check GitHub's signature on it, and that it was signed for that repository."],
  ["Naming a repo proves nothing.", "Anyone can write someone else's repo into a contract. A rebuild only counts for a repo when the source archive is one of that repo's own releases, or when GitHub signed a record for it."],
  ["When code changes.", "A contract's code can be replaced without its ID changing. A verdict belongs to the code, so new code starts unverified, and we say that it changed."],
  ["Following the money.", "Published code can still take a cut. So the Guard warns you when a Stellar asset goes to an address that isn't yours, isn't in the call and isn't a contract the call runs, even if all the code is verified. It can't see a theft that happens in a later transaction."],
  ["Verified is not audited.", "A match tells you which source you are trusting. It doesn't tell you the source is good."],
  ["Registry names.", "Names that start with unverified/ haven't been reviewed by the Stellar Registry. That is about the name, not the code, so a contract can have an unreviewed name and a verified build."],
];

export default function HowPage() {
  return (
    <main className="pm-ice how">
      <div className="wrap">
        <h1 className="pm-heading">
          How a verdict is made. <em>Proofmark doesn&apos;t ask you to trust it. It shows its work and writes testnet results to Stellar.</em>
        </h1>
        <DeepDive />

        <section className="how-section">
          <h2 className="pm-heading">What each verdict means. <em>And what it doesn&apos;t.</em></h2>
          <div className="levels">
            <div className="level level--head" aria-hidden="true"><span>Verdict</span><span>What it proves</span><span>What it doesn&apos;t prove</span></div>
            {LEVELS.map(({ state, proves, limits }) => (
              <div key={state} className="level">
                <h3>{VERDICTS[state].full}</h3>
                <p><span className="level-label">What it proves</span>{proves}</p>
                <p><span className="level-label">What it doesn&apos;t prove</span>{limits}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="how-section" id="why">
          <h2 className="pm-heading">Why not use what&apos;s already there? <em>Proofmark starts from the transaction you are about to sign, not from a contract you already know to look up.</em></h2>
          <div className="levels">
            <div className="level level--head" aria-hidden="true"><span>Already there</span><span>What it does</span><span>What it leaves open</span></div>
            {ALTERNATIVES.map(({ name, does, gap }) => (
              <div key={name} className="level">
                <h3>{name}</h3>
                <p><span className="level-label">What it does</span>{does}</p>
                <p><span className="level-label">What it leaves open</span>{gap}</p>
              </div>
            ))}
          </div>
          <p className="how-sample">
            It matters on mainnet today. We found 49 different contract codes in use there, and 7 had a GitHub build
            record for that exact code. We looked at 12 moments across the week before 26 Dec 2026, and you can{" "}
            <a href={`${GITHUB_REPO}/blob/main/scripts/sample-mainnet.mjs`} target="_blank" rel="noreferrer">run the count again</a>.
          </p>
        </section>

        <section className="how-section">
          <h2 className="pm-heading">The details.</h2>
          <div className="how-notes">
            {NOTES.map(([title, text]) => <p key={title}><b>{title}</b> {text}</p>)}
          </div>
        </section>
      </div>
    </main>
  );
}
