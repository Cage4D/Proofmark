import { Module } from "@nestjs/common";
import { LookupController } from "./lookup.controller";
import { LookupService } from "./lookup.service";
import { VerificationModule } from "../verification/verification.module";
import { StellarModule } from "../stellar/stellar.module";

@Module({
  imports: [VerificationModule, StellarModule],
  controllers: [LookupController],
  providers: [LookupService],
})
export class LookupModule {}
