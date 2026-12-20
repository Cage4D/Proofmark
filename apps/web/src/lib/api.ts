import {
  ActivityResponse,
  ContractResponse,
  DemoConfigResponse,
  DemoFundResponse,
  GuardInspectResponse,
  GuardSubmittedResponse,
  HealthResponse,
  LookupResponse,
  VerifyResponse,
  WasmResponse,
  type ActivityItem,
  type ContractDetail,
  type DemoConfig,
  type GuardResult,
  type Health,
  type LookupResult,
  type WasmDetail,
} from "@proofmark/shared";
import type { z } from "zod";

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4000";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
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
  health: () => request<{ data: Health }>("/v1/health", HealthResponse).then((r) => r.data),
  lookup: (q: string, network = "testnet") =>
    request<{ data: LookupResult }>(`/v1/lookup?q=${encodeURIComponent(q)}&network=${network}`, LookupResponse).then((r) => r.data),
  getContract: (network: string, id: string) =>
    request<{ data: ContractDetail }>(`/v1/contracts/${network}/${encodeURIComponent(id)}`, ContractResponse).then((r) => r.data),
  verifyContract: (network: string, id: string) =>
    request(`/v1/contracts/${network}/${encodeURIComponent(id)}/verify`, VerifyResponse, { method: "POST" }).then((r) => r.data),
  getActivity: (limit = 10) =>
    request<{ data: { items: ActivityItem[] } }>(`/v1/activity?limit=${limit}`, ActivityResponse).then((r) => r.data.items),
  inspectGuard: (body: { unsignedTxXdr: string; network: string; sourceAccount?: string; demoLabel?: "real" | "copycat" }) =>
    request<{ data: GuardResult }>("/v1/guard/inspect", GuardInspectResponse, { method: "POST", body: JSON.stringify(body) }).then((r) => r.data),
  markGuardSubmitted: (id: string, txHash: string) =>
    request("/v1/guard/inspections/" + encodeURIComponent(id) + "/submitted", GuardSubmittedResponse, { method: "POST", body: JSON.stringify({ txHash }) }).then((r) => r.data),
  demoFund: (accountId: string) => request("/v1/demo/fund", DemoFundResponse, { method: "POST", body: JSON.stringify({ accountId }) }).then((r) => r.data),
  getDemoConfig: () => request<{ data: DemoConfig }>("/v1/demo/config", DemoConfigResponse).then((r) => r.data),
  getWasm: (network: string, hash: string) =>
    request<{ data: WasmDetail }>(`/v1/wasm/${network}/${encodeURIComponent(hash)}`, WasmResponse).then((r) => r.data),
};
