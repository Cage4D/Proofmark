import { Body, Controller, Headers, HttpCode, Post, type RawBodyRequest, Req } from "@nestjs/common";
import { RebuildCallbackRequest } from "@proofmark/shared";
import type { Request } from "express";
import { ApiError } from "../common/api-error";
import { assertCallbackSignature } from "../common/callback-signature";
import { safeStringEqual } from "../common/error-utils";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { env } from "../config";
import { VerificationService } from "../verification/verification.service";

@Controller("v1/internal")
export class InternalController {
  constructor(private readonly verification: VerificationService) {}

  @Post("rebuild-callback")
  @HttpCode(200)
  async rebuildCallback(
    @Body(new ZodValidationPipe(RebuildCallbackRequest)) body: RebuildCallbackRequest,
    @Req() request: RawBodyRequest<Request>,
    @Headers("x-proofmark-signature") signature?: string,
    @Headers("authorization") auth?: string,
  ) {
    const secret = env().REBUILD_CALLBACK_SECRET;
    const admin = env().ADMIN_TOKEN;
    if (secret) {
      assertCallbackSignature(request.rawBody, signature, secret);
    } else {
      if (!admin) {
        throw new ApiError(401, "UNAUTHORIZED", "Callback is not configured.");
      }
      if (!auth || !safeStringEqual(auth, `Bearer ${admin}`)) {
        throw new ApiError(401, "UNAUTHORIZED", "Unauthorized.");
      }
    }

    const data = await this.verification.handleRebuildCallback(body);
    return { data };
  }
}
