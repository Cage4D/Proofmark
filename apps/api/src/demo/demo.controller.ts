import { Body, Controller, Get, Post } from "@nestjs/common";
import { DemoConfigResponse, DemoFundRequest, DemoFundResponse } from "@proofmark/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { DemoService } from "./demo.service";

@Controller("v1/demo")
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get("config")
  getConfig() {
    return DemoConfigResponse.parse({ data: this.demo.getConfig() });
  }

  @Post("fund")
  async fund(@Body(new ZodValidationPipe(DemoFundRequest)) body: DemoFundRequest) {
    const data = await this.demo.fund(body.address);
    return DemoFundResponse.parse({ data });
  }
}
