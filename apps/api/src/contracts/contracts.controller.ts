import { Controller, Get, Param, Post } from "@nestjs/common";
import { ContractResponse, VerifyResponse } from "@proofmark/shared";
import { VerificationService } from "../verification/verification.service";

@Controller("v1/contracts")
export class ContractsController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:id")
  async get(@Param("network") network: "testnet" | "mainnet", @Param("id") id: string) {
    const data = await this.verification.getContractDetail(network, id);
    return ContractResponse.parse({ data });
  }

  @Post(":network/:id/verify")
  async verify(@Param("network") network: "testnet" | "mainnet", @Param("id") id: string) {
    const data = await this.verification.verifyContract(network, id);
    return VerifyResponse.parse({ data });
  }
}
