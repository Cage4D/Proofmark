import { Module } from "@nestjs/common";
import { VerificationService } from "./verification.service";
import { GithubAttestationService } from "./github-attestation.service";

@Module({
  providers: [VerificationService, GithubAttestationService],
  exports: [VerificationService],
})
export class VerificationModule {}
