import { Controller, Get } from "@nestjs/common";
import { HealthResponse } from "@proofmark/shared";
import { env } from "../config";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";

@Controller("v1/health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
  ) {}

  /** Always answers 200, so an outage at Stellar doesn't make the host restart a working API. */
  @Get()
  async getHealth() {
    const [db, latestLedger] = await Promise.all([
      withTimeout(this.prisma.$queryRaw`SELECT 1`).then(() => "ok" as const, () => "down" as const),
      withTimeout(this.stellar.latestLedger()).catch(() => null),
    ]);
    return HealthResponse.parse({
      data: {
        ok: db === "ok",
        network: env().STELLAR_NETWORK,
        time: new Date().toISOString(),
        db,
        rpc: latestLedger === null ? "down" : "ok",
        latestLedger,
      },
    });
  }
}

const TIMEOUT_MS = 3000;

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
