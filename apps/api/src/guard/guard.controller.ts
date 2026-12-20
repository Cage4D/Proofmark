import { Body, Controller, Param, Post } from "@nestjs/common";
import { GuardInspectResponse, GuardSubmittedResponse } from "@proofmark/shared";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { GuardService } from "./guard.service";

const InspectBody = z.object({
  unsignedTxXdr: z.string().min(1),
  network: z.enum(["testnet", "mainnet"]).default("testnet"),
  sourceAccount: z.string().optional(),
  demoLabel: z.string().optional(),
});

const SubmittedBody = z.object({ txHash: z.string().min(1) });

@Controller("v1/guard")
export class GuardController {
  constructor(private readonly guard: GuardService) {}

  @Post("inspect")
  async inspect(@Body(new ZodValidationPipe(InspectBody)) body: z.infer<typeof InspectBody>) {
    const data = await this.guard.inspect(body);
    return GuardInspectResponse.parse({ data });
  }

  @Post("inspections/:id/submitted")
  async submitted(@Param("id") id: string, @Body(new ZodValidationPipe(SubmittedBody)) body: z.infer<typeof SubmittedBody>) {
    const data = await this.guard.markSubmitted(id, body.txHash);
    return GuardSubmittedResponse.parse({ data });
  }
}
