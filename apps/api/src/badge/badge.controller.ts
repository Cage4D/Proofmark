import { Controller, Get, Header, Param } from "@nestjs/common";
import { VerificationService } from "../verification/verification.service";

const COLORS: Record<string, string> = {
  MATCHED: "#1f9d63",
  ATTESTED: "#2f7d5f",
  BUILT_IN: "#5f7a8a",
  NONE: "#8a7a52",
  MISMATCH: "#c84b4b",
};

@Controller("v1/badge")
export class BadgeController {
  constructor(private readonly verification: VerificationService) {}

  @Get(":network/:id.svg")
  @Header("Content-Type", "image/svg+xml; charset=utf-8")
  async badge(@Param("network") network: "testnet" | "mainnet", @Param("id") id: string) {
    let label = "Not found";
    let color = "#6b7280";
    try {
      const detail = await this.verification.getContractDetail(network, id);
      label = detail.verdict.label;
      color = COLORS[detail.verdict.level] ?? color;
    } catch {
      // keep not found badge
    }
    const left = "Proofmark";
    const lW = 72;
    const rW = Math.max(80, label.length * 6.6 + 16);
    const w = lW + rW;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(left)}: ${esc(label)}"><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="${w}" height="20" rx="4" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lW}" height="20" fill="#2b3442"/><rect x="${lW}" width="${rW}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${lW / 2}" y="14">${esc(left)}</text><text x="${lW + rW / 2}" y="14">${esc(label)}</text></g></svg>`;
  }
}
