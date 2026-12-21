import "reflect-metadata";
import { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { PassThrough } from "node:stream";
import { Controller, type ExecutionContext, Module, Post } from "@nestjs/common";
import { APP_GUARD, NestFactory, type Reflector } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { ApiExceptionFilter } from "./api-exception.filter";
import { RateLimit, RateLimitGuard, type RateLimitOptions } from "./rate-limit.guard";
import { configureTrustProxy } from "./trust-proxy";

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

  it("ignores x-forwarded-for directly in the guard and uses req.ip only", () => {
    const guard = makeGuard({ bucket: "verify", limit: 1, windowMs: 60_000 });
    expect(
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "198.51.100.1" } })),
    ).toBe(true);
    expect(() =>
      guard.canActivate(makeContext({ ip: "127.0.0.1", headers: { "x-forwarded-for": "198.51.100.2" } })),
    ).toThrowError(expect.objectContaining({ status: 429, code: "RATE_LIMITED" }));
  });
});

@Controller("test-limit")
class TestRateLimitController {
  @Post()
  @RateLimit({ bucket: "test-proxy", limit: 2, windowMs: 60_000 })
  handle() {
    return { ok: true };
  }
}

@Module({
  controllers: [TestRateLimitController],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
class TestRateLimitModule {}

async function dispatchPost(
  app: NestExpressApplication,
  opts: { remoteAddress: string; forwardedFor?: string },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const expressApp = app.getHttpAdapter().getInstance();
  const socketStream = new PassThrough();
  const socket = Object.assign(socketStream, {
    remoteAddress: opts.remoteAddress,
  }) as unknown as Socket;

  const req = new IncomingMessage(socket);
  req.method = "POST";
  req.url = "/test-limit";
  req.headers = {
    host: "127.0.0.1",
    "content-length": "0",
    ...(opts.forwardedFor ? { "x-forwarded-for": opts.forwardedFor } : {}),
  };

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
      resolve({ status: res.statusCode, body });
    });

    expressApp(req, res);
    req.push(null);
  });
}

describe("RateLimitGuard trust proxy integration", () => {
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
    } finally {
      await app.close();
    }
  });

  it("uses the client IP appended by the proxy when TRUST_PROXY=1 and ignores spoofed leftmost values", async () => {
    const app = await createApp(1);
    try {
      // Spoofed leftmost XFF changes on every call, but the proxy appends the same real client IP (203.0.113.5).
      const r1 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.1, 203.0.113.5" });
      const r2 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.2, 203.0.113.5" });
      const r3 = await dispatchPost(app, { remoteAddress: "127.0.0.1", forwardedFor: "198.51.100.3, 203.0.113.5" });
      // A different real client IP appended by the proxy gets its own bucket.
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
});
