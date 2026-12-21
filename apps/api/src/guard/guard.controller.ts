import { Body, Controller, Param, Post } from "@nestjs/common";
import {
  GuardInspectRequest,
  GuardInspectResponse,
  GuardSubmittedRequest,
  GuardSubmittedResponse,
} from "@proofmark/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { GuardService } from "./guard.service";

@Controller("v1/guard")
export class GuardController {
  constructor(private readonly guard: GuardService) {}

  @Post("inspect")
  async inspect(@Body(new ZodValidationPipe(GuardInspectRequest)) body: GuardInspectRequest) {
    const data = await this.guard.inspect(body);
    return GuardInspectResponse.parse({ data });
  }

  @Post("inspections/:id/submitted")
  async submitted(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(GuardSubmittedRequest)) body: GuardSubmittedRequest,
  ) {
    const data = await this.guard.markSubmitted(id, body.txHash);
    return GuardSubmittedResponse.parse({ data });
  }
}
