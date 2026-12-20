export type ApiErrorCode =
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "RPC_DOWN"
  | "RATE_LIMITED"
  | "REBUILD_FAILED"
  | "INTERNAL"
  | "UNAUTHORIZED"
  | "CONFLICT"
  | "INVALID_TX";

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
