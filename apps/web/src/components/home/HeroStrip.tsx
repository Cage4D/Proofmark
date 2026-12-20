import { Badge } from "../BadgeSnippet";
import { ButtonStill } from "../Button";
import { ProductCard, UiRow } from "../ProductCard";
import { Pill, VerdictPill } from "../VerdictPill";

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
          <UiRow label={<Key>Repo</Key>}><Value>cage4d/orbit-vault</Value></UiRow>
          <UiRow label={<Key>Commit</Key>}><Value>8f3c1a2</Value></UiRow>
          <UiRow label={<Key>Rebuilt</Key>}><Value>Matched</Value></UiRow>
          <UiRow label={<Key>GitHub</Key>}><Value>Signed record</Value></UiRow>
        </div>
      </ProductCard>
      <ProductCard title="The Guard." text="Checks every contract a transaction touches, before you sign." href="/demo">
        <p className="still-title">Before you sign</p>
        <p className="still-note">Deposit 10 USDC, 3 contracts</p>
        <UiRow label="Orbit Vault"><VerdictPill verdict="NONE" short /></UiRow>
        <UiRow label="USDC token"><VerdictPill verdict="BUILT_IN" short /></UiRow>
        <UiRow label="orbit-token"><VerdictPill verdict="MATCHED" short /></UiRow>
        <div className="still-act">
          <ButtonStill variant="accent" small>Don&apos;t sign</ButtonStill>
          <ButtonStill variant="ghost" small>Sign anyway</ButtonStill>
        </div>
      </ProductCard>
      <ProductCard title="Recent checks." text="Every lookup and Guard decision on testnet, live." href="/#checks">
        <UiRow label="orbit-vault"><VerdictPill verdict="MATCHED" short /></UiRow>
        <UiRow mono label="CCQ7…4MVA"><VerdictPill verdict="NONE" short /></UiRow>
        <UiRow label="Guard"><Pill tone="verified">Signed</Pill></UiRow>
        <UiRow label="orbit-token"><VerdictPill verdict="ATTESTED" short /></UiRow>
        <UiRow label="Guard"><Pill tone="unverified">Stopped</Pill></UiRow>
        <UiRow mono label="CBWZ…J2QK"><VerdictPill verdict="CHECKING" /></UiRow>
      </ProductCard>
      <ProductCard title="A badge for your README." text="Show people the contract is the code in your repo." href="/docs#badge">
        <div className="still-badge"><Badge verdict="MATCHED" /></div>
        <pre className="still-code">[![Proofmark](https://proofmark.dev/badge/testnet/CAOR…7VQX.svg)](https://proofmark.dev/c/testnet/CAOR…7VQX)</pre>
        <div className="still-copy"><ButtonStill small>Copy</ButtonStill></div>
      </ProductCard>
      <ProductCard title="Code fingerprints." text="See every contract running the same code." href="/search">
        <p className="still-hash">9d4e2b17c0a85f6e3b1d…a4f0</p>
        <p className="still-note">4 contracts run this code</p>
        <UiRow mono label="CAOR…7VQX"><span>orbit-vault</span></UiRow>
        <UiRow mono label="CDK3…P0LM"><span>orbit-vault-2</span></UiRow>
        <UiRow mono label="CB8E…R2WA"><Key>unnamed</Key></UiRow>
      </ProductCard>
    </div>
  );
}
