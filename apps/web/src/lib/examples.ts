import type { DemoConfig } from "@proofmark/shared";
import type { SearchExample } from "@/components/SearchBox";

const BLEND_POOL_FACTORY = "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6";

/** The copycat has no Registry name, so its chip needs the address from the demo config. */
export function searchExamples(config?: DemoConfig): SearchExample[] {
  const copycat = config?.contracts.copycat?.contractId;
  return [
    { label: "orbit-vault", q: "orbit-vault" },
    copycat
      ? { label: "Orbit Vault (copycat)", href: `/c/testnet/${copycat}` }
      : { label: "Orbit Vault (copycat)", q: "orbit-vault-copycat" },
    { label: "Blend pool factory (testnet)", q: BLEND_POOL_FACTORY },
  ];
}
