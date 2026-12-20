import { Module } from "@nestjs/common";
import { WasmController } from "./wasm.controller";
import { VerificationModule } from "../verification/verification.module";

@Module({
  imports: [VerificationModule],
  controllers: [WasmController],
})
export class WasmModule {}
