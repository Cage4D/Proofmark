import type { PrismaService } from "../prisma/prisma.service";
import type { StellarService } from "../stellar/stellar.service";
import { CheckRunnerService } from "./check-runner.service";
import { ContractDetailService } from "./contract-detail.service";
import { ContractResolverService } from "./contract-resolver.service";
import type { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import type { StellarExpertService } from "./stellar-expert.service";
import { VerdictStoreService } from "./verdict-store.service";
import { VerificationService } from "./verification.service";

/** Wires the verification services by hand, for scripts and tests that run without Nest. */
export function createVerification(deps: {
  prisma: PrismaService;
  stellar: StellarService;
  github: GithubAttestationService;
  stellarExpert: StellarExpertService;
  dispatcher?: RebuildDispatcherService;
}): VerificationService {
  const { prisma, stellar, github, stellarExpert, dispatcher = new RebuildDispatcherService(prisma) } = deps;
  const store = new VerdictStoreService(prisma, stellar);
  const runner = new CheckRunnerService(prisma, github, stellarExpert, dispatcher, store);
  const resolver = new ContractResolverService(prisma, stellar, runner, store);
  return new VerificationService(prisma, dispatcher, store, runner, resolver, new ContractDetailService(prisma, store));
}
