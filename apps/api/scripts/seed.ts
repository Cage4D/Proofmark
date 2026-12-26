/**
 * Seed the database through the real verification pipeline: every contract
 * listed here is resolved on Stellar testnet and run through metadata
 * parsing, SEP-55 and SEP-58 (queued). Verdicts are never invented — a
 * contract with no proof gets NONE because the pipeline found no proof.
 *
 * Run: pnpm --filter @proofmark/api seed
 */
import "dotenv/config";
import { retry } from "../src/common/retry";
import { PrismaService } from "../src/prisma/prisma.service";
import { StellarService } from "../src/stellar/stellar.service";
import { GithubAttestationService } from "../src/verification/github-attestation.service";
import { createVerification } from "../src/verification/create-verification";
import { applyKnownNames, knownContracts } from "../src/verification/known-contracts";
import { StellarExpertService } from "../src/verification/stellar-expert.service";

const NETWORK = "testnet" as const;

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

  for (const entry of knownContracts()) {
    try {
      const res = await retry(() => verification.verifyContract(NETWORK, entry.id), { tries: 4, waitMs: 5000 });
      const detail = await verification.getContractDetail(NETWORK, entry.id);
      console.log(`${entry.name}: ${detail.verdict.level} (${res.status})`);
      ok += 1;
    } catch (e) {
      console.warn(`seed skipped ${entry.name}: ${e instanceof Error ? e.message : String(e)}`);
      failed += 1;
    }
  }

  await applyKnownNames(prisma);
  console.log(`Seeded ${ok} contracts through the real pipeline (${failed} skipped).`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
