import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import {
  GuardInspectRequest,
  GuardInspectResponse,
  GuardSubmittedRequest,
  GuardSubmittedResponse,
} from "@proofmark/shared";
import { RateLimit } from "../common/rate-limit.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { GuardService } from "./guard.service";

const ONE_MINUTE_MS = 60_000;

@Controller("v1/guard")
export class GuardController {
  constructor(private readonly guard: GuardService) {}

  @Post("inspect")
  @HttpCode(200)
  @RateLimit({
    bucket: "guard-inspect",
    limit: 30,
    windowMs: ONE_MINUTE_MS,
    message: "Too many requests. Try again in a minute.",
  })
  async inspect(@Body(new ZodValidationPipe(GuardInspectRequest)) body: GuardInspectRequest) {
    const data = await this.guard.inspect(body);
    return GuardInspectResponse.parse({ data });
  }

  @Post("inspections/:id/submitted")
  @HttpCode(200)
  @RateLimit({ bucket: "guard-submitted", limit: 30, windowMs: ONE_MINUTE_MS })
  async submitted(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(GuardSubmittedRequest)) body: GuardSubmittedRequest,
  ) {
    const data = await this.guard.markSubmitted(id, body.txHash);
    return GuardSubmittedResponse.parse({ data });
  }
}
