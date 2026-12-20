import "./home.css";
import { AudienceCard } from "@/components/AudienceCard";
import { BadgeSnippet } from "@/components/BadgeSnippet";
import { ButtonLink } from "@/components/Button";
import { CodeBlock } from "@/components/CodeBlock";
import { ContractSearch } from "@/components/ContractSearch";
import { CopyCommand } from "@/components/CopyButton";
import { DeepDive } from "@/components/DeepDive";
import { GapChip } from "@/components/GapChip";
import { Hands } from "@/components/Hands";
import { Seal } from "@/components/Seal";
import { StatCard } from "@/components/StatCard";
import { FocusSearchButton } from "@/components/home/FocusSearchButton";
import { HeroStrip } from "@/components/home/HeroStrip";
import { LiveChecks } from "@/components/home/LiveChecks";
import { SameButton } from "@/components/home/SameButton";
import { GUARD_SNIPPET } from "@/lib/snippets";

const BADGE = "[![Proofmark](https://proofmark.dev/badge/testnet/CAOR…7VQX.svg)](https://proofmark.dev/c/testnet/CAOR…7VQX)";

export default function Home() {
  return (
    <main>
      <section className="hero pm-grid">
        <div className="wrap">
          <p className="pm-status">Checks contracts on Stellar testnet, with proof recorded on-chain</p>
          <h1 className="pm-display-xl">Know what you&apos;re signing.</h1>
          <p className="pm-sub">
            Anyone about to use a Stellar app can see, before signing, whether the contract&apos;s code matches its published source.
          </p>
          <div className="hero-search"><ContractSearch /></div>
          <div className="ctas">
            <ButtonLink href="/demo" variant="primary">Try the before-you-sign check</ButtonLink>
            <ButtonLink href="/how">How we verify</ButtonLink>
          </div>
          <HeroStrip />
        </div>
      </section>

      <section className="gap">
        <div className="wrap">
          <h2><span className="pm-mark">Most Stellar contracts can&apos;t <br className="wide-only" />prove their code yet.</span></h2>
          <p className="pm-lede gap-lede">
            A wallet shows you a button. It doesn&apos;t show you whether the code behind it is the code its authors published.
            Most contracts can&apos;t prove that yet, and the person signing should be told.
          </p>
        </div>
        <div className="gap-art"><Hands /><GapChip /></div>
        <div className="wrap stats">
          <StatCard source="Checked on testnet" sample value={38} of={1204}><p>contract codes we&apos;ve checked have build proof.</p></StatCard>
          <StatCard source="Guard, last 24 hours" sample value={214}><p>transactions checked before signing. 9 stopped.</p></StatCard>
        </div>
      </section>

      <SameButton />

      <section className="wrap checks" id="checks">
        <div>
          <h2 className="pm-heading">Checks on Stellar testnet, as they happen.</h2>
          <p>Every lookup and every Guard decision shows up here, with a link to the transaction.</p>
          <FocusSearchButton />
        </div>
        <LiveChecks />
      </section>

      <section className="pm-ice deep">
        <div className="wrap">
          <h2 className="pm-heading">
            How a verdict is made. <em>Proofmark doesn&apos;t ask you to trust it. It shows its work and writes the result to Stellar.</em>
          </h2>
          <DeepDive />
        </div>
      </section>

      <section className="aud">
        <div className="wrap">
          <h2 className="pm-heading">
            One verdict, wherever people sign. <em>Proofmark is for the person signing and for everyone who builds the screen they sign on.</em>
          </h2>
          <div className="audience">
            <AudienceCard icon="person" title="People signing">See whether a contract runs its published source before you approve anything.</AudienceCard>
            <AudienceCard icon="wallet" title="Wallets">Run the Guard in your confirm screen and stop unproven contracts by default.</AudienceCard>
            <AudienceCard icon="code" title="App teams">Publish with build proof and show the badge, so users can check you in one click.</AudienceCard>
            <AudienceCard icon="eye" title="Explorers">Show the same plain verdict next to every contract page.</AudienceCard>
          </div>
        </div>
      </section>

      <section className="teams">
        <div className="wrap">
          <h2 className="pm-heading">
            Show people your contract is the code in your repo. <em>Add a badge to your README, or put the Guard in your app&apos;s signing flow.</em>
          </h2>
          <div className="split">
            <BadgeSnippet verdict="MATCHED" display={BADGE} markdown={BADGE} />
            <CodeBlock title="Add the check to your app" aside="@proofmark/guard" code={GUARD_SNIPPET} />
          </div>
        </div>
      </section>

      <section className="closeband pm-grid">
        <div className="wrap close">
          <div>
            <h2>Check a contract before your next signature.</h2>
            <p className="pm-lede">No wallet, no account. Look one up, or watch the Guard stop a copycat on testnet.</p>
            <div className="ctas">
              <ButtonLink href="/demo" variant="primary">Try the before-you-sign check</ButtonLink>
              <CopyCommand command="npm i @proofmark/guard" />
            </div>
          </div>
          <Seal />
        </div>
      </section>
    </main>
  );
}
