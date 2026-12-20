import { Body, Controller, Headers, Post, UnauthorizedException } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { VerificationService } from "../verification/verification.service";
import { env } from "../config";
import { ApiError } from "../common/api-error";

const RebuildCallback = z.object({
  checkId: z.string().min(1),
  status: z.enum(["PASSED", "FAILED", "ERROR"]),
  originalHash: z.string().optional(),
  rebuiltHash: z.string().optional(),
  image: z.string().optional(),
  sourceSha256: z.string().optional(),
  sourceUri: z.string().optional(),
  runUrl: z.string().optional(),
  log: z.string().optional(),
});

@Controller("v1/internal")
export class InternalController {
  constructor(private readonly verification: VerificationService) {}

  @Post("rebuild-callback")
  async rebuildCallback(
    @Body(new ZodValidationPipe(RebuildCallback)) body: z.infer<typeof RebuildCallback>,
    @Headers("x-proofmark-signature") signature?: string,
    @Headers("authorization") auth?: string,
  ) {
    const secret = env().REBUILD_CALLBACK_SECRET;
    const admin = env().ADMIN_TOKEN;
    if (secret) {
      // verification service checks signature; pass through
    } else if (admin) {
      const expected = `Bearer ${admin}`;
      if (auth !== expected) throw new ApiError(401, "UNAUTHORIZED", "Unauthorized.");
    } else {
      throw new ApiError(401, "UNAUTHORIZED", "Callback is not configured.");
    }

    const data = await this.verification.handleRebuildCallback(body, signature ?? null);
    return { data };
  }
}
