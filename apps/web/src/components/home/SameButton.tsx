import { ButtonStill } from "../Button";
import type { GuardRow } from "../GuardDialog";
import { DuelSide } from "./DuelSide";

const usdc: GuardRow = { contractId: "CBIE…USDC", name: "USDC", level: "BUILT_IN", isBuiltIn: true };
const token: GuardRow = { contractId: "CDMN…T0KN", name: "orbit-token", level: "ATTESTED", isBuiltIn: false };
const copycat: GuardRow = { contractId: "CCQ7…4MVA", name: "Orbit Vault (copycat)", level: "NONE", isBuiltIn: false };
const vault: GuardRow = { contractId: "CAOR…7VQX", name: "Orbit Vault", level: "MATCHED", isBuiltIn: false };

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
            turn={0}
            name="Orbit Vault (copycat, for the demo)"
            verdict="NONE"
            summary="Deposit 10 USDC touches 3 contracts. One has no build proof."
            alert="Orbit Vault (copycat) isn't verified. Nobody has shown this code matches a published source."
            contracts={[copycat, usdc, token]}
            actions={<><ButtonStill variant="accent">Don&apos;t sign</ButtonStill><ButtonStill variant="ghost">Sign anyway</ButtonStill></>}
            note="Not signed. Nothing left your account."
          />
          <DuelSide
            turn={1}
            name="Orbit Vault"
            verdict="MATCHED"
            summary="Deposit 10 USDC touches 3 contracts. All of them match their published source."
            contracts={[vault, usdc, token]}
            actions={<><ButtonStill variant="primary">Continue to sign</ButtonStill><ButtonStill variant="ghost">Cancel</ButtonStill></>}
            note="Deposited 10 USDC. Transaction 4b9e…c21f on testnet."
          />
        </div>
      </div>
    </section>
  );
}
