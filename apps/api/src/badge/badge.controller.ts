import { Controller, Get, Header, Param } from "@nestjs/common";
import type { Level, Network } from "@proofmark/shared";
import { NetworkPipe } from "../common/network.pipe";
import { VerificationService } from "../verification/verification.service";

const BADGE_COLORS: Record<Level, string> = {
  MATCHED: "#1f9d63",
  ATTESTED: "#2f7d5f",
  BUILT_IN: "#5f7a8a",
  NONE: "#8a7a52",
  MISMATCH: "#c84b4b",
};

const BADGE_LEFT_LABEL = "Proofmark";
const BADGE_LEFT_WIDTH = 72;
const BADGE_MIN_RIGHT_WIDTH = 80;
const BADGE_CHAR_WIDTH = 6.6;
const BADGE_HORIZONTAL_PADDING = 16;
const BADGE_FALLBACK_LABEL = "Not found";
const BADGE_FALLBACK_COLOR = "#6b7280";

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

@Controller("v1/badge")
export class BadgeController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:id.svg")
  @Header("Content-Type", "image/svg+xml; charset=utf-8")
  @Header("Cache-Control", "max-age=300")
  async badge(@Param("network", NetworkPipe) network: Network, @Param("id") id: string) {
    let label = BADGE_FALLBACK_LABEL;
    let color = BADGE_FALLBACK_COLOR;
    try {
      const detail = await this.verification.getContractDetail(network, id);
      label = detail.verdict.label;
      color = BADGE_COLORS[detail.verdict.level] ?? color;
    } catch {
      // Unknown or unreachable contract renders the neutral fallback badge.
    }
    const rightWidth = Math.max(BADGE_MIN_RIGHT_WIDTH, label.length * BADGE_CHAR_WIDTH + BADGE_HORIZONTAL_PADDING);
    const totalWidth = BADGE_LEFT_WIDTH + rightWidth;
    const escapedLeft = escapeXml(BADGE_LEFT_LABEL);
    const escapedLabel = escapeXml(label);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${escapedLeft}: ${escapedLabel}"><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="${totalWidth}" height="20" rx="4" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${BADGE_LEFT_WIDTH}" height="20" fill="#2b3442"/><rect x="${BADGE_LEFT_WIDTH}" width="${rightWidth}" height="20" fill="${color}"/><rect width="${totalWidth}" height="20" fill="url(#s)"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${BADGE_LEFT_WIDTH / 2}" y="14">${escapedLeft}</text><text x="${BADGE_LEFT_WIDTH + rightWidth / 2}" y="14">${escapedLabel}</text></g></svg>`;
  }
}
