import { env } from "../config";
import type { PrismaService } from "../prisma/prisma.service";

export type KnownContract = { id: string; name: string };

/** Contracts we know by name: a few real third-party ones on testnet, then ours, whose IDs come from the environment. */
export function knownContracts(): KnownContract[] {
  const { DEMO_VAULT_ID, DEMO_COPYCAT_ID, DEMO_TOKEN_ID, VERDICTS_CONTRACT_ID } = env();
  return [
    { id: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6", name: "blend-pool-factory" },
    { id: "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA", name: "blend-backstop" },
    { id: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63", name: "reflector-base" },
    { id: DEMO_VAULT_ID, name: "orbit-vault" },
    { id: DEMO_COPYCAT_ID, name: "orbit-vault-copycat" },
    { id: DEMO_TOKEN_ID, name: "demo-usdc" },
    { id: VERDICTS_CONTRACT_ID, name: "proofmark-verdicts" },
  ].filter((contract): contract is KnownContract => Boolean(contract.id));
}

/**
 * Puts each name on the contract that holds it now. When we redeploy one of ours, the contract
 * that had the name before becomes "<name>-legacy", so a search by name finds the current one.
 */
export async function applyKnownNames(prisma: PrismaService, contracts = knownContracts()): Promise<void> {
  for (const { id, name } of contracts) {
    await prisma.contract.updateMany({
      where: { network: "testnet", displayName: name, contractId: { not: id } },
      data: { displayName: `${name}-legacy` },
    });
    await prisma.contract.updateMany({
      where: { network: "testnet", contractId: id },
      data: { displayName: name },
    });
  }
}
