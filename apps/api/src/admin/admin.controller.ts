import { Controller, Headers, Post } from "@nestjs/common";
import { env } from "../config";
import { ApiError } from "../common/api-error";
import { VerificationService } from "../verification/verification.service";

const SEED_CONTRACTS = [
  "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6",
  "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA",
  "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
];

@Controller("v1/admin")
export class AdminController {
  constructor(private readonly verification: VerificationService) {}

  @Post("reseed")
  async reseed(@Headers("x-admin-token") token?: string) {
    const expected = env().ADMIN_TOKEN;
    if (!expected || token !== expected) throw new ApiError(401, "UNAUTHORIZED", "Unauthorized.");
    const ids = [
      ...SEED_CONTRACTS,
      ...[env().DEMO_VAULT_ID, env().DEMO_COPYCAT_ID, env().DEMO_TOKEN_ID, env().VERDICTS_CONTRACT_ID].filter(
        (x): x is string => !!x,
      ),
    ];
    for (const id of ids) {
      try {
        await this.verification.getContractDetail("testnet", id);
        await this.verification.verifyContract("testnet", id);
      } catch {
        // skip contracts that are not reachable right now
      }
    }
    return { data: { ok: true } };
  }
}
