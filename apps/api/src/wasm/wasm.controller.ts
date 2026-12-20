import { Controller, Get, Param } from "@nestjs/common";
import { WasmResponse } from "@proofmark/shared";
import { VerificationService } from "../verification/verification.service";

@Controller("v1/wasm")
export class WasmController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:hash")
  async get(@Param("network") network: "testnet" | "mainnet", @Param("hash") hash: string) {
    const data = await this.verification.getWasmDetail(network, hash);
    return WasmResponse.parse({ data });
  }
}
