import { Controller, Get, Param, Post } from "@nestjs/common";
import { ContractResponse, VerifyResponse } from "@proofmark/shared";
import { RateLimit } from "../common/rate-limit.guard";
import { VerificationService } from "../verification/verification.service";

const ONE_MINUTE_MS = 60_000;

@Controller("v1/contracts")
export class ContractsController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:id")
  async get(@Param("network") network: "testnet" | "mainnet", @Param("id") id: string) {
    const data = await this.verification.getContractDetail(network, id);
    return ContractResponse.parse({ data });
  }

  @Post(":network/:id/verify")
  @RateLimit({
    bucket: "verify",
    limit: 5,
    windowMs: ONE_MINUTE_MS,
    message: "You've checked this a lot. Try again in a minute.",
  })
  async verify(@Param("network") network: "testnet" | "mainnet", @Param("id") id: string) {
    const data = await this.verification.verifyContract(network, id);
    return VerifyResponse.parse({ data });
  }
}
