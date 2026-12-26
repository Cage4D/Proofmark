import { Controller, Headers, HttpCode, Post } from "@nestjs/common";
import { ApiError } from "../common/api-error";
import { safeStringEqual } from "../common/error-utils";
import { env } from "../config";
import { knownContracts } from "../verification/known-contracts";
import { VerificationService } from "../verification/verification.service";

@Controller("v1/admin")
export class AdminController {
  constructor(private readonly verification: VerificationService) {}

  @Post("reseed")
  @HttpCode(200)
  async reseed(@Headers("x-admin-token") token?: string) {
    const expected = env().ADMIN_TOKEN;
    if (!expected || !token || !safeStringEqual(token, expected)) {
      throw new ApiError(401, "UNAUTHORIZED", "Unauthorized.");
    }
    for (const { id } of knownContracts()) {
      try {
        await this.verification.getContractDetail("testnet", id);
        await this.verification.verifyContract("testnet", id);
      } catch {
        // Skip contracts that are temporarily unreachable during reseed.
      }
    }
    return { data: { ok: true } };
  }
}
