export type ApiErrorCode =
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "RPC_DOWN"
  | "RATE_LIMITED"
  | "REBUILD_FAILED"
  | "INTERNAL"
  | "UNAUTHORIZED"
  | "CONFLICT"
  | "INVALID_TX"
  | "NO_CONTRACT_CALL";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export class RateLimitedError extends ApiError {
  readonly retryAfterSeconds: number;

  constructor(message: string, waitMs: number) {
    super(429, "RATE_LIMITED", message);
    this.retryAfterSeconds = Math.ceil(waitMs / 1000);
  }
}
