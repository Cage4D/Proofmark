import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { RateLimitGuard, type RateLimitOptions } from "./rate-limit.guard";

function makeContext(req: { ip?: string; headers?: Record<string, string>; body?: Record<string, unknown> }): ExecutionContext {
  return {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function makeGuard(options?: RateLimitOptions) {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(options),
  } as unknown as Reflector;
  return new RateLimitGuard(reflector);
}

describe("RateLimitGuard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows routes without @RateLimit metadata", () => {
    const guard = makeGuard(undefined);
    expect(guard.canActivate(makeContext({ ip: "1.2.3.4" }))).toBe(true);
  });

  it("enforces 5/min/IP on verify and resets after the window", () => {
    const guard = makeGuard({
      bucket: "verify",
      limit: 5,
      windowMs: 60_000,
      message: "You've checked this a lot. Try again in a minute.",
    });

    for (let i = 0; i < 5; i++) {
      expect(guard.canActivate(makeContext({ ip: "10.0.0.1" }))).toBe(true);
    }

    expect(() => guard.canActivate(makeContext({ ip: "10.0.0.1" }))).toThrow(ApiError);
    try {
      guard.canActivate(makeContext({ ip: "10.0.0.1" }));
    } catch (err) {
      expect(err).toMatchObject({
        status: 429,
        code: "RATE_LIMITED",
        message: "You've checked this a lot. Try again in a minute.",
      });
    }

    // Different IP is unaffected.
    expect(guard.canActivate(makeContext({ ip: "10.0.0.2" }))).toBe(true);

    // After 1 minute, original IP is allowed again.
    vi.advanceTimersByTime(60_001);
    expect(guard.canActivate(makeContext({ ip: "10.0.0.1" }))).toBe(true);
  });

  it("enforces 30/min/IP on guard inspect", () => {
    const guard = makeGuard({
      bucket: "guard-inspect",
      limit: 30,
      windowMs: 60_000,
    });

    for (let i = 0; i < 30; i++) {
      expect(guard.canActivate(makeContext({ ip: "10.0.0.9" }))).toBe(true);
    }
    expect(() => guard.canActivate(makeContext({ ip: "10.0.0.9" }))).toThrowError(
      expect.objectContaining({ status: 429, code: "RATE_LIMITED" }),
    );
  });

  it("enforces both 3/hour/IP and 1/address on demo fund", () => {
    const guard = makeGuard({
      bucket: "demo-fund",
      limit: 3,
      windowMs: 3_600_000,
      perAddressLimit: 1,
      message: "Test funds are limited per hour. Try again later.",
    });

    // Same address from a different IP is blocked on the 2nd attempt.
    expect(guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR1" } }))).toBe(true);
    expect(() =>
      guard.canActivate(makeContext({ ip: "10.0.0.2", body: { address: "GADDR1" } })),
    ).toThrowError(
      expect.objectContaining({
        status: 429,
        code: "RATE_LIMITED",
        message: "Test funds are limited per hour. Try again later.",
      }),
    );

    // Same IP with distinct addresses hits the 3/hour/IP limit on the 4th request.
    expect(guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR2" } }))).toBe(true);
    expect(guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR3" } }))).toBe(true);
    expect(() =>
      guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR4" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));

    // Window expiry resets both IP and address limits.
    vi.advanceTimersByTime(3_600_001);
    expect(guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR1" } }))).toBe(true);
  });

  it("uses the first IP from x-forwarded-for when present", () => {
    const guard = makeGuard({ bucket: "verify", limit: 1, windowMs: 60_000 });
    expect(
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } })),
    ).toBe(true);
    expect(() =>
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "203.0.113.5" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));
  });
});
