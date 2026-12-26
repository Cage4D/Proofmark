import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { DemoConfigResponse, DemoFundRequest, DemoFundResponse } from "@proofmark/shared";
import { RateLimit } from "../common/rate-limit.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { DemoService } from "./demo.service";

const ONE_HOUR_MS = 60 * 60 * 1000;
/** The limit protects the shared account behind the public demo. A local copy pays from its own. */
const FUNDINGS_PER_HOUR = process.env.NODE_ENV === "production" ? 3 : 100;

@Controller("v1/demo")
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get("config")
  getConfig() {
    return DemoConfigResponse.parse({ data: this.demo.getConfig() });
  }

  @Post("fund")
  @HttpCode(200)
  @RateLimit({
    bucket: "demo-fund",
    limit: FUNDINGS_PER_HOUR,
    windowMs: ONE_HOUR_MS,
    perAddressLimit: 1,
    message: "Test funds are limited per hour. Try again later.",
  })
  async fund(@Body(new ZodValidationPipe(DemoFundRequest)) body: DemoFundRequest) {
    const data = await this.demo.fund(body.address);
    return DemoFundResponse.parse({ data });
  }
}
