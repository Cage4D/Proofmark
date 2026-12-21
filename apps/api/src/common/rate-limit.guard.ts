import { CanActivate, ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { ApiError } from "./api-error";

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

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, number[]>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const ip = extractClientIp(req);
    const message = options.message ?? "Too many requests. Try again in a minute.";

    const ipKey = `${options.bucket}:ip:${ip}`;
    const ipHits = this.pruneHits(ipKey, now, options.windowMs);
    if (ipHits.length >= options.limit) {
      throw new ApiError(429, "RATE_LIMITED", message);
    }

    let addrKey: string | null = null;
    let addrHits: number[] | null = null;
    if (options.perAddressLimit !== undefined) {
      const address = extractBodyAddress(req.body);
      if (address) {
        addrKey = `${options.bucket}:addr:${address}`;
        addrHits = this.pruneHits(addrKey, now, options.windowMs);
        if (addrHits.length >= options.perAddressLimit) {
          throw new ApiError(429, "RATE_LIMITED", message);
        }
      }
    }

    ipHits.push(now);
    this.buckets.set(ipKey, ipHits);
    if (addrKey && addrHits) {
      addrHits.push(now);
      this.buckets.set(addrKey, addrHits);
    }

    if (this.buckets.size > PRUNE_THRESHOLD) {
      this.evictExpired(now, options.windowMs);
    }
    return true;
  }

  private pruneHits(key: string, now: number, windowMs: number): number[] {
    const cutoff = now - windowMs;
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) this.buckets.delete(key);
    else this.buckets.set(key, active);
    return active;
  }

  private evictExpired(now: number, maxWindowMs: number): void {
    const cutoff = now - maxWindowMs;
    for (const [key, hits] of this.buckets) {
      const active = hits.filter((ts) => ts > cutoff);
      if (active.length === 0) this.buckets.delete(key);
      else this.buckets.set(key, active);
    }
  }
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function extractBodyAddress(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("address" in body)) return null;
  const address = (body as { address?: unknown }).address;
  return typeof address === "string" && address.trim() ? address.trim() : null;
}
