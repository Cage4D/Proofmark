import { Module } from "@nestjs/common";
import { ContractsController } from "./contracts.controller";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [ContractsController],
})
export class ContractsModule {}
