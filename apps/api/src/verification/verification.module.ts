import { Module } from "@nestjs/common";
import { CheckRunnerService } from "./check-runner.service";
import { ContractDetailService } from "./contract-detail.service";
import { ContractResolverService } from "./contract-resolver.service";
import { GithubAttestationService } from "./github-attestation.service";
import { LocalRebuildService } from "./local-rebuild.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { RebuildPollerService } from "./rebuild-poller.service";
import { StellarExpertService } from "./stellar-expert.service";
import { VerdictStoreService } from "./verdict-store.service";
import { VerificationService } from "./verification.service";

@Module({
  providers: [
    VerificationService,
    GithubAttestationService,
    StellarExpertService,
    RebuildDispatcherService,
    RebuildPollerService,
    LocalRebuildService,
    VerdictStoreService,
    CheckRunnerService,
    ContractResolverService,
    ContractDetailService,
  ],
  exports: [VerificationService],
})
export class VerificationModule {}
