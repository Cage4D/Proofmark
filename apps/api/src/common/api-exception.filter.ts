import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import type { Response } from "express";
import { ApiError, type ApiErrorCode, RateLimitedError } from "./api-error";

const STATUS_TO_ERROR_CODE: Partial<Record<number, ApiErrorCode>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ApiError) {
      if (exception instanceof RateLimitedError) res.setHeader("Retry-After", exception.retryAfterSeconds);
      return res.status(exception.status).json({
        error: {
          code: exception.code,
          message: exception.message,
          ...(exception.details ? { details: exception.details } : {}),
        },
      });
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as { message?: string | string[]; error?: string };
      const message = Array.isArray(body?.message) ? body.message.join(", ") : body?.message || exception.message;
      const code: ApiErrorCode = STATUS_TO_ERROR_CODE[status] ?? "INTERNAL";
      return res.status(status).json({ error: { code, message } });
    }

    // Database and library errors name tables, queries and paths. Those belong in the log, not the reply.
    console.error("[proofmark] unexpected error", exception);
    return res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ error: { code: "INTERNAL", message: "Something went wrong on our side. Try again in a minute." } });
  }
}
