import { Module } from "@nestjs/common";
import { BadgeController } from "./badge.controller";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [BadgeController],
})
export class BadgeModule {}
