/**
 * Seed the database through the real verification pipeline: every contract
 * listed here is resolved on Stellar testnet and run through metadata
 * parsing, SEP-55 and SEP-58 (queued). Verdicts are never invented — a
 * contract with no proof gets NONE because the pipeline found no proof.
 *
 * Run: pnpm --filter @proofmark/api seed
 */
import "dotenv/config";
import { PrismaService } from "../src/prisma/prisma.service";
import { StellarService } from "../src/stellar/stellar.service";
import { GithubAttestationService } from "../src/verification/github-attestation.service";
import { createVerification } from "../src/verification/create-verification";
import { StellarExpertService } from "../src/verification/stellar-expert.service";

const NETWORK = "testnet" as const;

// Real third-party testnet contracts plus
// our own demo contracts when their IDs are configured.
const CONTRACTS: Array<{ id: string; name?: string }> = [
  { id: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6", name: "blend-pool-factory" },
  { id: "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA", name: "blend-backstop" },
  { id: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63", name: "reflector-base" },
  ...(process.env.DEMO_VAULT_ID ? [{ id: process.env.DEMO_VAULT_ID, name: "orbit-vault" }] : []),
  ...(process.env.DEMO_COPYCAT_ID ? [{ id: process.env.DEMO_COPYCAT_ID, name: "orbit-vault-copycat" }] : []),
  ...(process.env.DEMO_TOKEN_ID ? [{ id: process.env.DEMO_TOKEN_ID, name: "demo-usdc" }] : []),
  ...(process.env.VERDICTS_CONTRACT_ID ? [{ id: process.env.VERDICTS_CONTRACT_ID, name: "proofmark-verdicts" }] : []),
];

async function main() {
  const prisma = new PrismaService();
  const verification = createVerification({
    prisma,
    stellar: new StellarService(),
    github: new GithubAttestationService(),
    stellarExpert: new StellarExpertService(),
  });
  let ok = 0;
  let failed = 0;

  for (const entry of CONTRACTS) {
    try {
      await verification.getContractDetail(NETWORK, entry.id);
      if (entry.name) {
        await prisma.contract.update({
          where: { network_contractId: { network: NETWORK, contractId: entry.id } },
          data: { displayName: entry.name },
        });
      }
      const res = await verification.verifyContract(NETWORK, entry.id);
      const detail = await verification.getContractDetail(NETWORK, entry.id);
      console.log(`${entry.name ?? entry.id}: ${detail.verdict.level} (${res.status})`);
      ok += 1;
    } catch (e) {
      console.warn(`seed skipped ${entry.name ?? entry.id}: ${e instanceof Error ? e.message : String(e)}`);
      failed += 1;
    }
  }

  console.log(`Seeded ${ok} contracts through the real pipeline (${failed} skipped).`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
