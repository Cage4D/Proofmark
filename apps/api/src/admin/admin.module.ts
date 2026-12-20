import { Module } from "@nestjs/common";
import { AdminController } from "./admin.controller";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [AdminController],
})
export class AdminModule {}
