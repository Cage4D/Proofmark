import { Module } from "@nestjs/common";
import { InternalController } from "./internal.controller";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [InternalController],
})
export class InternalModule {}
