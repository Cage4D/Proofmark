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
import { isRegistryName } from "./query";
import { isServerAwake, serverAnswered, serverUnreachable } from "./serverStatus";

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

/** A sleeping server needs about a minute to start, so reads keep trying for this long before they fail. */
const WAKE_LIMIT = 90_000;
const RETRY_GAP = 3_000;

/** Nothing of ours answered: no connection, a timeout, or the host's own "starting up" page. */
export function isUnreachable(error: unknown): boolean {
  return error instanceof ApiError && error.code === "UNREACHABLE";
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  // Writes are sent once, so wake the server with a read first.
  if (init?.method === "POST") {
    await wakeServer();
    return send(path, schema, init);
  }
  const giveUpAt = Date.now() + WAKE_LIMIT;
  for (;;) {
    try {
      return await send(path, schema, { ...init, signal: AbortSignal.timeout(Math.max(giveUpAt - Date.now(), 1)) });
    } catch (error) {
      const last = Date.now() + RETRY_GAP >= giveUpAt || navigator.onLine === false;
      if (!isUnreachable(error) || last) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_GAP));
    }
  }
}

/** Returns at once if the server answered recently, otherwise waits for it to start. */
export async function wakeServer(): Promise<void> {
  if (!isServerAwake()) await api.health();
}

function unreachable(status = 0) {
  serverUnreachable();
  return new ApiError("We couldn't reach Proofmark. Try again in a minute.", status, "UNREACHABLE");
}

async function send<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  }).catch(() => { throw unreachable(); });
  const json = await res.json().catch(() => null);
  // Our API always answers in JSON, even for errors. Anything else came from the host in front of it.
  if (json === null) throw unreachable(res.status);
  serverAnswered();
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
  /** Testnet first, then mainnet. Names stay on testnet, the only Registry the API reads. */
  async lookupAnywhere(q: string): Promise<LookupResult> {
    const onTestnet = await api.lookup(q).catch((error: unknown) => {
      if (apiErrorStatus(error) === 404) return null;
      throw error;
    });
    // The API finds a fingerprint whichever network is asked, so go where a contract runs that code.
    if (onTestnet?.kind === "wasm" && onTestnet.wasmHash) {
      const usedOn = await Promise.all(["testnet", "mainnet"].map((network) =>
        api.getWasm(network, onTestnet.wasmHash!).then((wasm) => wasm.contracts.length > 0, () => false)));
      return !usedOn[0] && usedOn[1] ? { ...onTestnet, network: "mainnet" } : onTestnet;
    }
    if ((onTestnet && onTestnet.kind !== "not_found") || isRegistryName(q)) return onTestnet ?? { kind: "not_found", network: "testnet" };
    return api.lookup(q, "mainnet");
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
