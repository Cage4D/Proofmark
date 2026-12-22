import {
  ActivityResponse,
  ContractResponse,
  DemoConfigResponse,
  DemoFundResponse,
  GuardSubmittedResponse,
  HealthResponse,
  LookupResponse,
  StatsResponse,
  VerifyResponse,
  WasmResponse,
  type ActivityItem,
  type ContractDetail,
  type DemoConfig,
  type Health,
  type LookupResult,
  type Stats,
  type WasmDetail,
} from "@proofmark/shared";
import type { z } from "zod";
import { API_BASE } from "./links";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function apiErrorStatus(error: unknown): number | undefined {
  return error instanceof ApiError ? error.status : undefined;
}

export function apiErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message ?? `Request failed (${res.status})`;
    const code = json?.error?.code;
    throw new ApiError(msg, res.status, code);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.error("API parse error", path, parsed.error.flatten());
    throw new ApiError("Unexpected response from server.", 500, "INTERNAL");
  }
  return parsed.data;
}

export const api = {
  async health(): Promise<Health> {
    return (await request("/v1/health", HealthResponse)).data;
  },
  async lookup(q: string, network = "testnet"): Promise<LookupResult> {
    return (await request(`/v1/lookup?q=${encodeURIComponent(q)}&network=${network}`, LookupResponse)).data;
  },
  async getContract(network: string, id: string): Promise<ContractDetail> {
    return (await request(`/v1/contracts/${network}/${encodeURIComponent(id)}`, ContractResponse)).data;
  },
  async verifyContract(network: string, id: string) {
    return (await request(`/v1/contracts/${network}/${encodeURIComponent(id)}/verify`, VerifyResponse, { method: "POST" })).data;
  },
  async getStats(): Promise<Stats> {
    return (await request("/v1/stats", StatsResponse)).data;
  },
  async getActivity(limit = 10): Promise<ActivityItem[]> {
    return (await request(`/v1/activity?limit=${limit}`, ActivityResponse)).data.items;
  },
  async markGuardSubmitted(id: string, txHash: string) {
    return (
      await request(`/v1/guard/inspections/${encodeURIComponent(id)}/submitted`, GuardSubmittedResponse, {
        method: "POST",
        body: JSON.stringify({ txHash }),
      })
    ).data;
  },
  async demoFund(address: string) {
    return (await request("/v1/demo/fund", DemoFundResponse, { method: "POST", body: JSON.stringify({ address }) })).data;
  },
  async getDemoConfig(): Promise<DemoConfig> {
    return (await request("/v1/demo/config", DemoConfigResponse)).data;
  },
  async getWasm(network: string, hash: string): Promise<WasmDetail> {
    return (await request(`/v1/wasm/${network}/${encodeURIComponent(hash)}`, WasmResponse)).data;
  },
};
