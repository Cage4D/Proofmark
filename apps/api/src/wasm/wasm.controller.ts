import { Controller, Get, Param } from "@nestjs/common";
import { type Network, WasmResponse } from "@proofmark/shared";
import { NetworkPipe } from "../common/network.pipe";
import { RateLimit } from "../common/rate-limit.guard";
import { VerificationService } from "../verification/verification.service";

@Controller("v1/wasm")
export class WasmController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:hash")
  @RateLimit({ bucket: "contract", limit: 120, windowMs: 60_000 })
  async get(@Param("network", NetworkPipe) network: Network, @Param("hash") hash: string) {
    const data = await this.verification.getWasmDetail(network, hash);
    return WasmResponse.parse({ data });
  }
}
