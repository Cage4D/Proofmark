import { z } from "zod";

export const Network = z.enum(["testnet", "mainnet"]);
export const Level = z.enum(["MATCHED", "ATTESTED", "BUILT_IN", "NONE", "MISMATCH"]);
export const CheckMethod = z.enum(["META_PARSE", "SEP55_ATTESTATION", "SEP58_REBUILD", "STELLAR_EXPERT"]);
export const CheckStatus = z.enum(["QUEUED", "RUNNING", "PASSED", "FAILED", "NOT_APPLICABLE", "ERROR"]);
export const Decision = z.enum(["OK", "WARN", "BLOCK"]);

export const ApiError = z.object({
  error: z.object({
    code: z.enum(["BAD_REQUEST", "NOT_FOUND", "RPC_DOWN", "RATE_LIMITED", "REBUILD_FAILED", "INTERNAL", "UNAUTHORIZED", "CONFLICT", "INVALID_TX", "NO_CONTRACT_CALL"]),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const Verdict = z.object({
  level: Level,
  label: z.string(),
  reason: z.string(),
  checkedAt: z.string(),
  staleness: z.enum(["fresh", "stale"]),
  onchainTxHash: z.string().nullable().optional(),
});

export const Check = z.object({
  id: z.string(),
  method: CheckMethod,
  status: CheckStatus,
  summary: z.string(),
  details: z.record(z.string(), z.unknown()),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  /** Set when this is the last finished result and a newer try couldn't finish. */
  unfinishedRetry: z.object({ at: z.string(), summary: z.string() }).optional(),
});

export const WasmInfo = z.object({
  hash: z.string(),
  sizeBytes: z.number().nullable(),
  sourceRepo: z.string().nullable(),
  homeDomain: z.string().nullable(),
  gitCommit: z.string().nullable(),
  build: z.record(z.string(), z.unknown()).nullable(),
  attestation: z.record(z.string(), z.unknown()).nullable(),
  onchainTxHash: z.string().nullable().optional(),
});

export const ContractInfo = z.object({
  id: z.string(),
  network: Network,
  wasmHash: z.string().nullable(),
  displayName: z.string().nullable(),
  registry: z.record(z.string(), z.unknown()).nullable(),
  isBuiltIn: z.boolean(),
});

/** Different code we checked at the same address before: the contract was upgraded since. */
export const PreviousCode = z.object({
  wasmHash: z.string(),
  level: Level,
  lastCheckedAt: z.string(),
});

export const ContractDetail = z.object({
  contract: ContractInfo,
  wasm: WasmInfo.nullable(),
  verdict: Verdict,
  checks: z.array(Check),
  sharedWith: z.array(ContractInfo).optional(),
  previousCode: PreviousCode.nullable().optional(),
});

/** What was hashed into the on-chain record: SHA-256 of `document` is its `evidence_sha256`. */
export const RecordedEvidence = z.object({
  document: z.string(),
  sha256: z.string(),
  txHash: z.string(),
});

export const WasmDetail = z.object({
  wasm: WasmInfo,
  verdict: Verdict,
  checks: z.array(Check),
  contracts: z.array(ContractInfo),
  evidence: RecordedEvidence.nullable().optional(),
});

export const LookupResult = z.object({
  kind: z.enum(["contract", "wasm", "many", "not_found", "invalid"]),
  network: Network.optional(),
  contractId: z.string().optional(),
  wasmHash: z.string().optional(),
  matches: z.array(z.record(z.string(), z.unknown())).optional(),
});

export const GuardContract = z.object({
  contractId: z.string(),
  wasmHash: z.string().nullable(),
  level: Level,
  label: z.string(),
  reason: z.string(),
  isBuiltIn: z.boolean(),
  displayName: z.string().nullable().optional(),
  previousCode: PreviousCode.nullable().optional(),
});

/** One movement of a Stellar asset, seen when the transaction was simulated. Null means created or destroyed. */
export const TokenMove = z.object({
  asset: z.string(),
  issuer: z.string().nullable(),
  amount: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
});

export const GuardResult = z.object({
  inspectionId: z.string(),
  network: Network,
  decision: Decision,
  summary: z.string(),
  contracts: z.array(GuardContract),
  blockedBy: z.array(z.string()),
  moves: z.array(TokenMove).optional(),
  /** The moves that pay an address the call doesn't name. Any of these makes the decision at least WARN. */
  unexpected: z.array(TokenMove).optional(),
  checkedAt: z.string(),
  unsignedTxXdrHash: z.string(),
});

export const ActivityItem = z.object({
  type: z.enum(["check", "guard"]),
  at: z.string(),
  network: Network.optional(),
  contractId: z.string().optional(),
  displayName: z.string().nullable().optional(),
  level: Level.optional(),
  decision: Decision.optional(),
  contractCount: z.number().optional(),
  txHash: z.string().nullable().optional(),
});

/** Counts from our own database. `codesWithProof` is MATCHED or ATTESTED on the latest check. */
export const Stats = z.object({
  codesChecked: z.number().int().nonnegative(),
  codesWithProof: z.number().int().nonnegative(),
  guardChecks24h: z.number().int().nonnegative(),
  guardFlagged24h: z.number().int().nonnegative(),
});

export const Health = z.object({
  /** False when the database can't be reached. Lookups still need Stellar, reported in `rpc`. */
  ok: z.boolean(),
  network: Network,
  time: z.string(),
  db: z.enum(["ok", "down"]).optional(),
  rpc: z.enum(["ok", "down"]).optional(),
  latestLedger: z.number().nullable().optional(),
});

export const DemoContract = z.object({
  contractId: z.string(),
  name: z.string().nullish(),
  label: z.string().nullish(),
});

export const DemoConfig = z.object({
  network: Network,
  contracts: z.object({ real: DemoContract, copycat: DemoContract, usdc: DemoContract }),
  rpcUrl: z.string().optional(),
  horizonUrl: z.string().optional(),
  explorerBase: z.string().optional(),
  tokenCode: z.string().optional(),
  tokenIssuer: z.string().optional(),
});

// Request payloads
export const GuardInspectRequest = z.object({
  unsignedTxXdr: z.string().min(1),
  network: Network.default("testnet"),
  sourceAccount: z.string().optional(),
  demoLabel: z.string().optional(),
});

export const GuardSubmittedRequest = z.object({
  txHash: z.string().regex(/^[0-9a-f]{64}$/i, "must be a transaction hash (64 hex characters)"),
});

export const DemoFundRequest = z.object({
  address: z.string().min(1),
});

export const RebuildCallbackRequest = z.object({
  checkId: z.string().min(1),
  status: z.enum(["PASSED", "FAILED", "ERROR"]),
  originalHash: z.string().optional(),
  rebuiltHash: z.string().optional(),
  image: z.string().optional(),
  sourceSha256: z.string().optional(),
  sourceUri: z.string().optional(),
  runUrl: z.string().optional(),
  log: z.string().optional(),
});

// Response wrappers
export const HealthResponse = z.object({ data: Health });
export const LookupResponse = z.object({ data: LookupResult });
export const ContractResponse = z.object({ data: ContractDetail });
export const WasmResponse = z.object({ data: WasmDetail });
export const VerifyResponse = z.object({
  data: z.object({
    status: z.enum(["queued", "running", "complete"]),
    contract: ContractInfo,
    verdict: Verdict,
  }),
});
export const ActivityResponse = z.object({ data: z.object({ items: z.array(ActivityItem) }) });
export const StatsResponse = z.object({ data: Stats });
export const GuardInspectResponse = z.object({ data: GuardResult });
export const GuardSubmittedResponse = z.object({ data: z.object({ ok: z.boolean() }) });
export const DemoFundResponse = z.object({ data: z.object({ accountId: z.string(), usdcBalance: z.string(), xlmBalance: z.string() }) });
export const DemoConfigResponse = z.object({ data: DemoConfig });

export type Network = z.infer<typeof Network>;
export type Level = z.infer<typeof Level>;
export type CheckMethod = z.infer<typeof CheckMethod>;
export type CheckStatus = z.infer<typeof CheckStatus>;
export type Decision = z.infer<typeof Decision>;
export type Verdict = z.infer<typeof Verdict>;
export type Check = z.infer<typeof Check>;
export type WasmInfo = z.infer<typeof WasmInfo>;
export type ContractInfo = z.infer<typeof ContractInfo>;
export type PreviousCode = z.infer<typeof PreviousCode>;
export type ContractDetail = z.infer<typeof ContractDetail>;
export type RecordedEvidence = z.infer<typeof RecordedEvidence>;
export type WasmDetail = z.infer<typeof WasmDetail>;
export type LookupResult = z.infer<typeof LookupResult>;
export type GuardContract = z.infer<typeof GuardContract>;
export type TokenMove = z.infer<typeof TokenMove>;
export type GuardResult = z.infer<typeof GuardResult>;
export type ActivityItem = z.infer<typeof ActivityItem>;
export type Stats = z.infer<typeof Stats>;
export type Health = z.infer<typeof Health>;
export type DemoConfig = z.infer<typeof DemoConfig>;
export type GuardInspectRequest = z.infer<typeof GuardInspectRequest>;
export type GuardSubmittedRequest = z.infer<typeof GuardSubmittedRequest>;
export type DemoFundRequest = z.infer<typeof DemoFundRequest>;
export type RebuildCallbackRequest = z.infer<typeof RebuildCallbackRequest>;
