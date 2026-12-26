import {
  CallHandler,
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { type Observable, tap } from "rxjs";
import { env } from "../config";
import { RateLimitedError } from "./api-error";

export const RATE_LIMIT_KEY = "proofmark:rate_limit";

export type RateLimitOptions = {
  bucket: string;
  limit: number;
  windowMs: number;
  perAddressLimit?: number;
  message?: string;
};

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

const PRUNE_THRESHOLD = 1000;

type BucketEntry = {
  windowMs: number;
  hits: number[];
};

@Injectable()
export class RateLimitStore {
  private readonly buckets = new Map<string, BucketEntry>();

  /** How long until this key may try again. Zero when it is under its limit. */
  waitMs(key: string, now: number, windowMs: number, limit: number): number {
    const hits = this.pruneHits(key, now, windowMs);
    return hits.length < limit ? 0 : hits[hits.length - limit] + windowMs - now;
  }

  recordHit(key: string, now: number, windowMs: number): void {
    const active = this.pruneHits(key, now, windowMs);
    active.push(now);
    this.buckets.set(key, { windowMs, hits: active });

    if (this.buckets.size > PRUNE_THRESHOLD) {
      this.evictExpired(now);
    }
  }

  private pruneHits(key: string, now: number, windowMs: number): number[] {
    const cutoff = now - windowMs;
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const active = existing.hits.filter((ts) => ts > cutoff);
    if (active.length === 0) this.buckets.delete(key);
    else this.buckets.set(key, { windowMs, hits: active });
    return active;
  }

  private evictExpired(now: number): void {
    for (const [key, entry] of this.buckets) {
      const cutoff = now - entry.windowMs;
      const active = entry.hits.filter((ts) => ts > cutoff);
      if (active.length === 0) this.buckets.delete(key);
      else entry.hits = active;
    }
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimitStore) private readonly store: RateLimitStore,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const ip = extractClientIp(req);
    const refuseIfLimited = (key: string, limit: number) => {
      const waitMs = this.store.waitMs(key, now, options.windowMs, limit);
      if (waitMs > 0) throw new RateLimitedError(options.message ?? "Too many requests. Try again in a minute.", waitMs);
    };

    const ipKey = `${options.bucket}:ip:${ip}`;
    refuseIfLimited(ipKey, options.limit);

    if (options.perAddressLimit !== undefined) {
      const address = extractBodyAddress(req.body);
      if (address) refuseIfLimited(`${options.bucket}:addr:${address}`, options.perAddressLimit);
    }

    // Always count the IP attempt immediately; per-address quota is recorded
    // by RateLimitInterceptor only after a 2xx response so failed requests can retry.
    this.store.recordHit(ipKey, now, options.windowMs);
    return true;
  }
}

@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimitStore) private readonly store: RateLimitStore,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options || options.perAddressLimit === undefined) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const address = extractBodyAddress(req.body);
    if (!address) {
      return next.handle();
    }

    const addrKey = `${options.bucket}:addr:${address}`;
    return next.handle().pipe(
      tap(() => {
        const res = context.switchToHttp().getResponse<Response | undefined>();
        const status = res?.statusCode ?? 200;
        if (status >= 200 && status < 300) {
          this.store.recordHit(addrKey, Date.now(), options.windowMs);
        }
      }),
    );
  }
}

function extractClientIp(req: Request): string {
  const header = env().CLIENT_IP_HEADER;
  const value = header ? req.headers?.[header.toLowerCase()] : undefined;
  return (typeof value === "string" && value.trim()) || req.ip || "unknown";
}

function extractBodyAddress(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("address" in body)) return null;
  const address = (body as { address?: unknown }).address;
  return typeof address === "string" && address.trim() ? address.trim() : null;
}
