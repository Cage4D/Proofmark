import { Controller, Get, Query } from "@nestjs/common";
import { ActivityResponse } from "@proofmark/shared";
import { ActivityService } from "./activity.service";

@Controller("v1/activity")
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  async get(@Query("limit") limit?: string) {
    const n = limit ? Number(limit) : 10;
    const items = await this.activity.list(Number.isFinite(n) ? n : 10);
    return ActivityResponse.parse({ data: { items } });
  }
}
