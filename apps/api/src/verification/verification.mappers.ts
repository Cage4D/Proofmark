import { Prisma, type CheckRun, type Contract, type Verdict as PrismaVerdict, type Wasm } from "@prisma/client";
import type { Check, ContractInfo, Level, Network, Verdict, WasmInfo } from "@proofmark/shared";
import { levelLabel, staleness } from "../domain/verdict";

export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asRecord(value: Prisma.JsonValue | null | undefined): Record<string, unknown> | null {
  return isJsonRecord(value) ? value : null;
}

export function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function toNullableInputJson(value: unknown): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  return value === null || value === undefined ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

export function toContractInfo(contract: Pick<Contract, "contractId" | "network" | "wasmHash" | "displayName" | "registry" | "isBuiltIn">): ContractInfo {
  return {
    id: contract.contractId,
    network: contract.network as Network,
    wasmHash: contract.wasmHash ?? null,
    displayName: contract.displayName ?? null,
    registry: asRecord(contract.registry),
    isBuiltIn: Boolean(contract.isBuiltIn),
  };
}

export function toWasmInfo(wasm: Wasm, verdict?: Verdict): WasmInfo {
  return {
    hash: wasm.hash,
    sizeBytes: wasm.sizeBytes ?? null,
    sourceRepo: wasm.sourceRepo ?? null,
    homeDomain: wasm.homeDomain ?? null,
    gitCommit: wasm.gitCommit ?? null,
    build: asRecord(wasm.build),
    attestation: asRecord(wasm.attestation),
    onchainTxHash: verdict?.onchainTxHash ?? null,
  };
}

export function toCheck(checkRun: CheckRun): Check {
  return {
    id: checkRun.id,
    method: checkRun.method,
    status: checkRun.status,
    summary: checkRun.summary ?? "",
    details: asRecord(checkRun.details) ?? {},
    startedAt: checkRun.startedAt ? checkRun.startedAt.toISOString() : null,
    finishedAt: checkRun.finishedAt ? checkRun.finishedAt.toISOString() : null,
  };
}

export function toVerdict(
  row: Pick<PrismaVerdict, "level" | "reason" | "checkedAt" | "onchainTxHash">,
): Verdict {
  const checkedAt = row.checkedAt instanceof Date ? row.checkedAt : new Date(row.checkedAt);
  const level = row.level as Level;
  return {
    level,
    label: levelLabel(level),
    reason: row.reason,
    checkedAt: checkedAt.toISOString(),
    staleness: staleness(checkedAt),
    onchainTxHash: row.onchainTxHash ?? null,
  };
}
