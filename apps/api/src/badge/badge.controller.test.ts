import "reflect-metadata";
import { HEADERS_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vitest";
import type { VerificationService } from "../verification/verification.service";
import { BadgeController } from "./badge.controller";

describe("BadgeController", () => {
  it("sets Content-Type and Cache-Control: max-age=300 response headers", () => {
    const headers = Reflect.getMetadata(HEADERS_METADATA, BadgeController.prototype.badge) as Array<{
      name: string;
      value: string;
    }>;
    expect(headers).toContainEqual({ name: "Content-Type", value: "image/svg+xml; charset=utf-8" });
    expect(headers).toContainEqual({ name: "Cache-Control", value: "max-age=300" });
  });

  it("renders the SVG badge with the contract verdict label and color", async () => {
    const verification = {
      getContractDetail: vi.fn().mockResolvedValue({
        verdict: { level: "MATCHED", label: "Verified: rebuilt and matched" },
      }),
    } as unknown as VerificationService;

    const controller = new BadgeController(verification);
    const svg = await controller.badge("testnet", "C" + "A".repeat(55));
    expect(svg).toContain('aria-label="Proofmark: Verified: rebuilt and matched"');
    expect(svg).toContain('fill="#1f9d63"');
  });

  it("renders fallback SVG when the contract cannot be loaded", async () => {
    const verification = {
      getContractDetail: vi.fn().mockRejectedValue(new Error("not found")),
    } as unknown as VerificationService;

    const controller = new BadgeController(verification);
    const svg = await controller.badge("testnet", "bad-id");
    expect(svg).toContain('aria-label="Proofmark: Not found"');
    expect(svg).toContain('fill="#6b7280"');
  });
});
