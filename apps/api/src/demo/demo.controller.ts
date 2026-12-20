import { Body, Controller, Get, Post } from "@nestjs/common";
import { DemoConfigResponse, DemoFundResponse } from "@proofmark/shared";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { DemoService } from "./demo.service";

const FundBody = z.object({ accountId: z.string().min(1) });

@Controller("v1/demo")
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get("config")
  getConfig() {
    return DemoConfigResponse.parse({ data: this.demo.getConfig() });
  }

  @Post("fund")
  async fund(@Body(new ZodValidationPipe(FundBody)) body: z.infer<typeof FundBody>) {
    const data = await this.demo.fund(body.accountId);
    return DemoFundResponse.parse({ data });
  }
}
