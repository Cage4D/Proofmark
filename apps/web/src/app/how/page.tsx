import "./how.css";
import type { Metadata } from "next";
import { DeepDive } from "@/components/DeepDive";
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
    proves: "GitHub published a build record tying this exact code to a specific repo and commit. We check the record payload; its signature is checked only when sigstore is installed, and it is not installed here yet.",
    limits: "That we could rebuild it ourselves, or that the code is safe.",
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

const NOTES: [string, string][] = [
  ["Rebuild (SEP-58).", "The contract names its build image, its source archive and that archive's fingerprint. We run the same build in the pinned Stellar CLI image with our own rebuild runner (scripts/rebuild.ts) and compare the result with the code on-chain."],
  ["GitHub record (SEP-55).", "The standard asks a verifier to read the record and check that the hash and repository match. Our checker also verifies GitHub's signature when sigstore is available, though sigstore is not installed here yet."],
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
