import { Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { type Network, ContractResponse, VerifyResponse } from "@proofmark/shared";
import { NetworkPipe } from "../common/network.pipe";
import { RateLimit } from "../common/rate-limit.guard";
import { VerificationService } from "../verification/verification.service";

const ONE_MINUTE_MS = 60_000;

@Controller("v1/contracts")
export class ContractsController {
  constructor(private readonly verification: VerificationService) {}

  // Generous: a contract page refreshes every 5 seconds while a check runs.
  @Get(":network/:id")
  @RateLimit({ bucket: "contract", limit: 120, windowMs: ONE_MINUTE_MS })
  async get(@Param("network", NetworkPipe) network: Network, @Param("id") id: string) {
    const data = await this.verification.getContractDetail(network, id);
    return ContractResponse.parse({ data });
  }

  @Post(":network/:id/verify")
  @HttpCode(200)
  @RateLimit({
    bucket: "verify",
    limit: 5,
    windowMs: ONE_MINUTE_MS,
    message: "You've checked this a lot. Try again in a minute.",
  })
  async verify(@Param("network", NetworkPipe) network: Network, @Param("id") id: string) {
    const data = await this.verification.verifyContract(network, id);
    return VerifyResponse.parse({ data });
  }
}
