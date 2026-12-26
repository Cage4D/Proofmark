import "reflect-metadata";
import { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { PassThrough } from "node:stream";
import { Body, Controller, type ExecutionContext, Module, Post } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR, NestFactory, type Reflector } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { firstValueFrom, of, throwError } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { ApiExceptionFilter } from "./api-exception.filter";
import {
  RateLimit,
  RateLimitGuard,
  RateLimitInterceptor,
  type RateLimitOptions,
  RateLimitStore,
} from "./rate-limit.guard";
import { configureTrustProxy } from "./trust-proxy";

function makeContext(
  req: { ip?: string; headers?: Record<string, string>; body?: Record<string, unknown> },
  res: { statusCode?: number } = { statusCode: 201 },
): ExecutionContext {
  return {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

function makeRateLimit(options?: RateLimitOptions) {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(options),
  } as unknown as Reflector;
  const store = new RateLimitStore();
  return {
    store,
    guard: new RateLimitGuard(reflector, store),
    interceptor: new RateLimitInterceptor(reflector, store),
  };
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
    const { guard } = makeRateLimit(undefined);
    expect(guard.canActivate(makeContext({ ip: "1.2.3.4" }))).toBe(true);
  });

  it("enforces 5/min/IP on verify and resets after the window", () => {
    const { guard } = makeRateLimit({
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
    const { guard } = makeRateLimit({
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

  it("enforces both 3/hour/IP and 1/address on demo fund after success", async () => {
    const { guard, interceptor } = makeRateLimit({
      bucket: "demo-fund",
      limit: 3,
      windowMs: 3_600_000,
      perAddressLimit: 1,
      message: "Test funds are limited per hour. Try again later.",
    });

    const runSuccess = async (ip: string, address: string) => {
      const ctx = makeContext({ ip, body: { address } }, { statusCode: 201 });
      expect(guard.canActivate(ctx)).toBe(true);
      await firstValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));
    };

    // Same address from a different IP is blocked after a successful fund.
    await runSuccess("10.0.0.1", "GADDR1");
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
    await runSuccess("10.0.0.1", "GADDR2");
    await runSuccess("10.0.0.1", "GADDR3");
    expect(() =>
      guard.canActivate(makeContext({ ip: "10.0.0.1", body: { address: "GADDR4" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));

    // Window expiry resets both IP and address limits.
    vi.advanceTimersByTime(3_600_001);
    await runSuccess("10.0.0.1", "GADDR1");
  });

  it("does not burn per-address quota on failed fund, allowing retry, while blocking a second successful fund", async () => {
    const { guard, interceptor } = makeRateLimit({
      bucket: "demo-fund",
      limit: 3,
      windowMs: 3_600_000,
      perAddressLimit: 1,
      message: "Test funds are limited per hour. Try again later.",
    });

    // 1st attempt fails (e.g. NO_TRUSTLINE) — IP attempt counts, address quota does not.
    const failCtx = makeContext({ ip: "10.0.0.1", body: { address: "GRETRY1" } }, { statusCode: 201 });
    expect(guard.canActivate(failCtx)).toBe(true);
    await expect(
      firstValueFrom(
        interceptor.intercept(failCtx, {
          handle: () => throwError(() => new ApiError(400, "BAD_REQUEST", "Account is missing the Demo USDC trustline.")),
        }),
      ),
    ).rejects.toMatchObject({ status: 400, code: "BAD_REQUEST" });

    // Retry for the same address is allowed and succeeds.
    const retryCtx = makeContext({ ip: "10.0.0.1", body: { address: "GRETRY1" } }, { statusCode: 201 });
    expect(guard.canActivate(retryCtx)).toBe(true);
    await firstValueFrom(interceptor.intercept(retryCtx, { handle: () => of({ data: { tx_hash: "abc" } }) }));

    // A second request for the same address is now blocked with 429 (even from a new IP).
    expect(() =>
      guard.canActivate(makeContext({ ip: "10.0.0.2", body: { address: "GRETRY1" } })),
    ).toThrowError(
      expect.objectContaining({
        status: 429,
        code: "RATE_LIMITED",
        message: "Test funds are limited per hour. Try again later.",
      }),
    );
  });

  it("still counts failed attempts against the per-IP limit", async () => {
    const { guard, interceptor } = makeRateLimit({
      bucket: "demo-fund",
      limit: 3,
      windowMs: 3_600_000,
      perAddressLimit: 1,
      message: "Test funds are limited per hour. Try again later.",
    });

    for (let i = 0; i < 3; i++) {
      const ctx = makeContext({ ip: "10.0.0.9", body: { address: "GFAIL1" } });
      expect(guard.canActivate(ctx)).toBe(true);
      await expect(
        firstValueFrom(
          interceptor.intercept(ctx, {
            handle: () => throwError(() => new ApiError(503, "RPC_DOWN", "RPC error")),
          }),
        ),
      ).rejects.toMatchObject({ status: 503 });
    }

    // 4th attempt from the same IP is rate-limited even for a fresh address.
    expect(() =>
      guard.canActivate(makeContext({ ip: "10.0.0.9", body: { address: "GFRESH" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));
  });

  it("ignores x-forwarded-for directly in the guard and uses req.ip only", () => {
    const { guard } = makeRateLimit({ bucket: "verify", limit: 1, windowMs: 60_000 });
    expect(
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "198.51.100.1" } })),
    ).toBe(true);
    expect(() =>
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "198.51.100.2" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));
  });

  it("does not clear 1-hour demo-fund history when a 1-minute bucket triggers eviction past the prune threshold", async () => {
    const store = new RateLimitStore();
    const fundOptions: RateLimitOptions = {
      bucket: "demo-fund",
      limit: 3,
      windowMs: 3_600_000,
      perAddressLimit: 1,
      message: "Test funds are limited per hour. Try again later.",
    };
    const shortOptions: RateLimitOptions = {
      bucket: "guard-inspect",
      limit: 30,
      windowMs: 60_000,
    };

    const fundReflector = { getAllAndOverride: vi.fn().mockReturnValue(fundOptions) } as unknown as Reflector;
    const shortReflector = { getAllAndOverride: vi.fn().mockReturnValue(shortOptions) } as unknown as Reflector;
    const fundGuard = new RateLimitGuard(fundReflector, store);
    const fundInterceptor = new RateLimitInterceptor(fundReflector, store);
    const shortGuard = new RateLimitGuard(shortReflector, store);

    // Exhaust the 3/hour IP quota (and 1/address on GKEEP1) at t = 0.
    for (const addr of ["GKEEP1", "GKEEP2", "GKEEP3"]) {
      const ctx = makeContext({ ip: "10.0.1.1", body: { address: addr } }, { statusCode: 201 });
      expect(fundGuard.canActivate(ctx)).toBe(true);
      await firstValueFrom(fundInterceptor.intercept(ctx, { handle: () => of({ ok: true }) }));
    }

    // Fill 1001 distinct 1-minute buckets to exceed PRUNE_THRESHOLD (1000).
    for (let i = 0; i < 1001; i++) {
      expect(shortGuard.canActivate(makeContext({ ip: `192.0.2.${i}` }))).toBe(true);
    }

    // Advance 2 minutes: past the 1-minute window, well inside the 1-hour demo-fund window.
    vi.advanceTimersByTime(120_000);

    // Trigger eviction from a 1-minute request.
    expect(shortGuard.canActivate(makeContext({ ip: "198.51.100.99" }))).toBe(true);

    // Both the 1-hour IP quota and 1-hour per-address quota must still be enforced.
    expect(() =>
      fundGuard.canActivate(makeContext({ ip: "10.0.1.1", body: { address: "GFRESH" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));
    expect(() =>
      fundGuard.canActivate(makeContext({ ip: "10.0.1.2", body: { address: "GKEEP1" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));

    // After the full 1-hour window passes, demo-fund buckets do expire as expected.
    vi.advanceTimersByTime(3_480_001);
    expect(fundGuard.canActivate(makeContext({ ip: "10.0.1.1", body: { address: "GKEEP1" } }))).toBe(true);
  });
});

@Controller("test-limit")
class TestRateLimitController {
  @Post()
  @RateLimit({ bucket: "test-proxy", limit: 2, windowMs: 60_000 })
  handle() {
    return { ok: true };
  }

  @Post("fund")
  @RateLimit({
    bucket: "demo-fund",
    limit: 3,
    windowMs: 3_600_000,
    perAddressLimit: 1,
    message: "Test funds are limited per hour. Try again later.",
  })
  fund(@Body() body: { address?: string; fail?: boolean }) {
    if (body?.fail) {
      throw new ApiError(400, "BAD_REQUEST", "Account is missing the Demo USDC trustline.");
    }
    return { funded: body?.address };
  }
}

@Module({
  controllers: [TestRateLimitController],
  providers: [
    RateLimitStore,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
  ],
})
class TestRateLimitModule {}

async function dispatchPost(
  app: NestExpressApplication,
  opts: { url?: string; remoteAddress: string; forwardedFor?: string; body?: Record<string, unknown> },
): Promise<{ status: number; headers: Record<string, unknown>; body: Record<string, unknown> }> {
  const expressApp = app.getHttpAdapter().getInstance();
  const socketStream = new PassThrough();
  const socket = Object.assign(socketStream, {
    remoteAddress: opts.remoteAddress,
  }) as unknown as Socket;

  const req = new IncomingMessage(socket);
  req.method = "POST";
  req.url = opts.url ?? "/test-limit";
  req.headers = {
    host: "127.0.0.1",
    "content-length": "0",
    ...(opts.forwardedFor ? { "x-forwarded-for": opts.forwardedFor } : {}),
  };
  if (opts.body) {
    Object.assign(req, { body: opts.body, _body: true });
  }

  const chunks: Buffer[] = [];
  socketStream.on("data", (chunk: Buffer) => chunks.push(chunk));

  const res = new ServerResponse(req);
  res.assignSocket(socket);

  return await new Promise((resolve, reject) => {
    res.on("error", reject);
    res.on("finish", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const sep = raw.indexOf("\r\n\r\n");
      const text = sep >= 0 ? raw.slice(sep + 4) : raw;
      const body = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {};
      resolve({ status: res.statusCode, headers: res.getHeaders(), body });
    });

    expressApp(req, res);
    req.push(null);
  });
}

describe("RateLimitGuard + RateLimitInterceptor HTTP integration", () => {
  async function createApp(trustProxyHops: number): Promise<NestExpressApplication> {
    const app = await NestFactory.create<NestExpressApplication>(TestRateLimitModule, { logger: false });
    configureTrustProxy(app, trustProxyHops);
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    return app;
  }

  it("limits by socket IP when trust proxy is off even with random X-Forwarded-For headers", async () => {
    const app = await createApp(0);
    try {
      const r1 = await dispatchPost(app, { remoteAddress: "10.0.0.50", forwardedFor: "198.51.100.1" });
      const r2 = await dispatchPost(app, { remoteAddress: "10.0.0.50", forwardedFor: "198.51.100.2" });
      const r3 = await dispatchPost(app, { remoteAddress: "10.0.0.50", forwardedFor: "198.51.100.3" });

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(429);
      expect(r3.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(Number(r3.headers["retry-after"])).toBeGreaterThan(0);
      expect(Number(r3.headers["retry-after"])).toBeLessThanOrEqual(60);
    } finally {
      await app.close();
    }
  });

  it("uses the client IP appended by the proxy when TRUST_PROXY=1 and ignores spoofed leftmost values", async () => {
    const app = await createApp(1);
    try {
      const r1 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.1, 203.0.113.5" });
      const r2 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.2, 203.0.113.5" });
      const r3 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.3, 203.0.113.5" });
      const r4 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.3, 203.0.113.6" });

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(429);
      expect(r3.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(r4.status).toBe(201);
    } finally {
      await app.close();
    }
  });

  it("allows retry after a failed fund over HTTP, then blocks a second fund for the same address", async () => {
    const app = await createApp(0);
    try {
      // Failed attempt (e.g. missing trustline) returns 400 and does not burn address quota.
      const r1 = await dispatchPost(app, {
        url: "/test-limit/fund",
        remoteAddress: "10.0.0.70",
        body: { address: "GDEMO_RETRY", fail: true },
      });
      // Retry for the same address succeeds with 201 and records the address quota.
      const r2 = await dispatchPost(app, {
        url: "/test-limit/fund",
        remoteAddress: "10.0.0.70",
        body: { address: "GDEMO_RETRY", fail: false },
      });
      // Subsequent fund for the same address (even from another IP) returns 429.
      const r3 = await dispatchPost(app, {
        url: "/test-limit/fund",
        remoteAddress: "10.0.0.71",
        body: { address: "GDEMO_RETRY", fail: false },
      });

      expect(r1.status).toBe(400);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(429);
      expect(r3.body).toMatchObject({
        error: {
          code: "RATE_LIMITED",
          message: "Test funds are limited per hour. Try again later.",
        },
      });
    } finally {
      await app.close();
    }
  });
});
