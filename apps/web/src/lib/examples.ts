import type { DemoConfig } from "@proofmark/shared";
import type { SearchExample } from "@/components/SearchBox";
import { DEMO_COPYCAT_ID, DEMO_VAULT_ID } from "@/lib/links";

/** The Registry's own contract: a real mainnet contract that isn't ours. */
const MAINNET_REGISTRY = "CDU4M3LDIOUJJ5F3YXKJ4EJEP5VPRPG6N2LJ5HOQIMN7MNGL3NS3EGUY";
const BLEND_POOL_FACTORY = "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6";

/** Both vault chips open the exact contract: a name search can also match older deployments. */
export function searchExamples(config?: DemoConfig): SearchExample[] {
  const real = config?.contracts.real?.contractId ?? DEMO_VAULT_ID;
  const copycat = config?.contracts.copycat?.contractId ?? DEMO_COPYCAT_ID;
  return [
    { label: "orbit-vault", href: `/c/testnet/${real}` },
    { label: "Orbit Vault (copycat)", href: `/c/testnet/${copycat}` },
    { label: "Blend pool factory (testnet)", q: BLEND_POOL_FACTORY },
    { label: "Stellar Registry (mainnet)", href: `/c/mainnet/${MAINNET_REGISTRY}` },
  ];
}
