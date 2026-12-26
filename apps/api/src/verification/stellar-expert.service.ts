import { Injectable } from "@nestjs/common";
import type { CheckStatus, Network } from "@proofmark/shared";

const STELLAR_EXPERT_API_BASE = "https://api.stellar.expert/explorer";
const USER_AGENT = "proofmark";
const TIMEOUT_MS = 8000;

type StellarExpertContractResponse = {
  validation?: {
    status?: string;
    repository?: string;
    commit?: string;
  };
};

export type StellarExpertCheckResult = {
  status: CheckStatus;
  summary: string;
  details: Record<string, unknown>;
  finished: true;
};

/**
 * Queries Stellar Expert's public contract validation record.
 * Shown as an informational check signal; never determines the Proofmark verdict level.
 */
@Injectable()
export class StellarExpertService {
  async check(network: Network, contractId: string): Promise<StellarExpertCheckResult> {
    const host = network === "mainnet" ? "public" : "testnet";
    try {
      const response = await fetch(`${STELLAR_EXPERT_API_BASE}/${host}/contract/${contractId}`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        return {
          status: "NOT_APPLICABLE",
          summary: response.status === 404 ? "Stellar Expert has no record for this contract." : "Stellar Expert didn't answer.",
          details: { httpStatus: response.status },
          finished: true,
        };
      }
      const body = (await response.json()) as StellarExpertContractResponse;
      const validation = body.validation;
      if (validation?.status === "verified") {
        return {
          status: "PASSED",
          summary: "Listed as validated on Stellar Expert.",
          details: {
            provider: "Stellar Expert",
            repository: validation.repository ?? null,
            commit: validation.commit ?? null,
          },
          finished: true,
        };
      }
      return {
        status: "NOT_APPLICABLE",
        summary: "Not listed as validated on Stellar Expert.",
        details: {},
        finished: true,
      };
    } catch {
      return {
        status: "NOT_APPLICABLE",
        summary: "Stellar Expert wasn't reachable.",
        details: {},
        finished: true,
      };
    }
  }
}
