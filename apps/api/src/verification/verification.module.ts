import { Module } from "@nestjs/common";
import { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { StellarExpertService } from "./stellar-expert.service";
import { VerificationService } from "./verification.service";

@Module({
  providers: [
    VerificationService,
    GithubAttestationService,
    StellarExpertService,
    RebuildDispatcherService,
  ],
  exports: [VerificationService],
})
export class VerificationModule {}
