import { ButtonStill } from "../Button";
import type { GuardRow } from "../GuardDialog";
import { DuelSide } from "./DuelSide";

const usdc: GuardRow = { contractId: "CAK2…LECX", name: "USDC", level: "BUILT_IN", isBuiltIn: true };
const copycat: GuardRow = { contractId: "CCXA…GYDV", name: "Orbit Vault (copycat)", level: "NONE", isBuiltIn: false };
const vault: GuardRow = { contractId: "CD7M…NJYN", name: "Orbit Vault", level: "MATCHED", isBuiltIn: false };

export function SameButton() {
  return (
    <section className="duel" aria-labelledby="duel-title">
      <div className="wrap duel-head">
        <h2 className="pm-display-m" id="duel-title">Same button.<br /><em>Different code.</em></h2>
        <p className="pm-lede">
          Both vaults ask you to deposit 10 USDC. Only one runs the code its authors published. The Guard checks every
          contract a transaction touches and tells you which, before you sign.
        </p>
      </div>
      <div className="duel-sides">
        <div className="wrap">
          <DuelSide
            name="Orbit Vault (copycat, for the demo)"
            verdict="NONE"
            summary="Deposit 10 USDC touches 2 contracts. One has no build proof."
            alert="Orbit Vault (copycat) isn't verified. Nobody has shown this code matches a published source."
            contracts={[copycat, usdc]}
            actions={<><ButtonStill variant="accent">Don&apos;t sign</ButtonStill><ButtonStill variant="ghost">Sign anyway</ButtonStill></>}
            note="Not signed. Nothing left your account."
          />
          <DuelSide
            name="Orbit Vault"
            verdict="MATCHED"
            summary="Deposit 10 USDC touches 2 contracts. Both are accounted for."
            contracts={[vault, usdc]}
            actions={<><ButtonStill variant="primary">Continue to sign</ButtonStill><ButtonStill variant="ghost">Cancel</ButtonStill></>}
            note="You sign knowing what the code is."
          />
        </div>
      </div>
    </section>
  );
}
