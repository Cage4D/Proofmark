import { Badge } from "../BadgeSnippet";
import { ButtonStill } from "../Button";
import { ProductCard, UiRow } from "../ProductCard";
import { Pill, VerdictPill } from "../VerdictPill";
import { ORBIT_VAULT } from "@/lib/orbit-vault";

const Value = ({ children }: { children: string }) => <span className="pm-row__v">{children}</span>;
const Key = ({ children }: { children: string }) => <span className="pm-row__k">{children}</span>;

/** Five slices of the product, as stills. Each card links to the real thing. */
export function HeroStrip() {
  return (
    <div className="strip" role="group" aria-label="What Proofmark shows you">
      <ProductCard title="A plain verdict." text="One label and one sentence for any contract on Stellar." href="/search?q=orbit-vault">
        <p className="still-id">orbit-vault</p>
        <p className="still-name">Orbit Vault</p>
        <VerdictPill verdict="MATCHED" />
        <div className="still-gap">
          <UiRow label={<Key>Repo</Key>}><Value>{ORBIT_VAULT.repo}</Value></UiRow>
          <UiRow label={<Key>Commit</Key>}><Value>{ORBIT_VAULT.commit}</Value></UiRow>
          <UiRow label={<Key>Rebuilt</Key>}><Value>Matched</Value></UiRow>
          <UiRow label={<Key>GitHub</Key>}><Value>Signed record</Value></UiRow>
        </div>
      </ProductCard>
      <ProductCard title="The Guard." text="Checks every contract a transaction touches, before you sign." href="/demo">
        <p className="still-title">Before you sign</p>
        <p className="still-note">Deposit 10 USDC, 2 contracts</p>
        <UiRow label="Orbit Vault (copycat)"><VerdictPill verdict="NONE" short /></UiRow>
        <UiRow label="USDC token"><VerdictPill verdict="BUILT_IN" short /></UiRow>
        <div className="still-act">
          <ButtonStill variant="accent" small>Don&apos;t sign</ButtonStill>
          <ButtonStill variant="ghost" small>Sign anyway</ButtonStill>
        </div>
      </ProductCard>
      <ProductCard title="Recent checks." text="Every lookup and Guard decision on testnet, live." href="/#checks">
        <UiRow label="orbit-vault"><VerdictPill verdict="MATCHED" short /></UiRow>
        <UiRow label="blend-pool-factory"><VerdictPill verdict="NONE" short /></UiRow>
        <UiRow label="Guard"><Pill tone="verified">Signed</Pill></UiRow>
        <UiRow label="orbit-vault-copycat"><VerdictPill verdict="NONE" short /></UiRow>
        <UiRow label="Guard"><Pill tone="unverified">Stopped</Pill></UiRow>
        <UiRow label="reflector-base"><VerdictPill verdict="NONE" short /></UiRow>
      </ProductCard>
      <ProductCard title="A badge for your README." text="Show people the contract is the code in your repo." href="/docs#badge">
        <div className="still-badge"><Badge verdict="MATCHED" /></div>
        <pre className="still-code">[![Proofmark](…/v1/badge/testnet/CD7M…NJYN.svg)](…/c/testnet/CD7M…NJYN)</pre>
        <div className="still-copy"><ButtonStill small>Copy</ButtonStill></div>
      </ProductCard>
      <ProductCard title="Code fingerprints." text="See every contract running the same code." href="/search">
        <p className="still-hash">{ORBIT_VAULT.codeShort}</p>
        <p className="still-note">1 contract we know runs this code</p>
        <UiRow mono label={ORBIT_VAULT.contractShort}><span>{ORBIT_VAULT.name}</span></UiRow>
      </ProductCard>
    </div>
  );
}
