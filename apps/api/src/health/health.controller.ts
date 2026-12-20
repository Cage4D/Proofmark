import { Controller, Get } from "@nestjs/common";
import { HealthResponse } from "@proofmark/shared";

@Controller("v1/health")
export class HealthController {
  @Get()
  getHealth() {
    const body = {
      data: {
        ok: true,
        network: "testnet" as const,
        time: new Date().toISOString(),
      },
    };
    return HealthResponse.parse(body);
  }
}
