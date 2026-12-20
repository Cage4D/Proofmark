import { Module } from "@nestjs/common";
import { GuardController } from "./guard.controller";
import { GuardService } from "./guard.service";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [GuardController],
  providers: [GuardService],
})
export class GuardModule {}
