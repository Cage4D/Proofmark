import { Controller, Get } from "@nestjs/common";
import { StatsResponse } from "@proofmark/shared";
import { StatsService } from "./stats.service";

@Controller("v1/stats")
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  async get() {
    return StatsResponse.parse({ data: await this.stats.get() });
  }
}
