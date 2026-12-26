/** The five answers Proofmark gives about a contract's code. */
export type Level = "MATCHED" | "ATTESTED" | "BUILT_IN" | "NONE" | "MISMATCH";

/** OK: let the person sign. WARN: some code has no build proof, or money goes to an address the call doesn't name. BLOCK: some code isn't its published source. */
export type Decision = "OK" | "WARN" | "BLOCK";

export type GuardContract = {
  contractId: string;
  wasmHash: string | null;
  level: Level;
  /** Short label to show, for example "Not verified". */
  label: string;
  /** One plain sentence to show under the label. */
  reason: string;
  isBuiltIn: boolean;
  displayName?: string | null;
  /** Set when the contract ran different code the last time Proofmark checked it. */
  previousCode?: { wasmHash: string; level: Level; lastCheckedAt: string } | null;
};

/** A Stellar asset that changes hands when the transaction is simulated. */
export type TokenMove = {
  asset: string;
  issuer: string | null;
  amount: string;
  from: string | null;
  to: string | null;
};

export type GuardResult = {
  inspectionId: string;
  network: "testnet" | "mainnet";
  decision: Decision;
  /** One plain sentence about the whole transaction. */
  summary: string;
  /** Every contract the transaction touches. The one it calls comes first. */
  contracts: GuardContract[];
  /** IDs of the contracts behind a WARN or BLOCK. */
  blockedBy: string[];
  moves?: TokenMove[];
  /** The moves that pay an address the call doesn't name, whoever wrote the code. Always empty on an OK. */
  unexpected?: TokenMove[];
  checkedAt: string;
  /** SHA-256 of the transaction text that was checked. */
  unsignedTxXdrHash: string;
};

export type InspectTransactionOptions = {
  network: "testnet" | "mainnet";
  /** Base URL of a Proofmark API. */
  apiBase: string;
  sourceAccount?: string;
  demoLabel?: "real" | "copycat";
  /** How long to wait before giving up. Default 30 seconds. */
  timeoutMs?: number;
};

/** The check didn't finish. Treat it as "don't sign yet", never as an OK. */
export class GuardError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "GuardError";
    this.code = code;
  }
}

/** The person was shown the result and chose not to sign. */
export class NotSignedError extends Error {
  readonly result: GuardResult;
  constructor(result: GuardResult) {
    super(result.summary);
    this.name = "NotSignedError";
    this.result = result;
  }
}

const DEFAULT_TIMEOUT_MS = 30_000;
const LEVELS: readonly unknown[] = ["MATCHED", "ATTESTED", "BUILT_IN", "NONE", "MISMATCH"];
const DECISIONS: readonly unknown[] = ["OK", "WARN", "BLOCK"];

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null;

function isResult(value: unknown): value is GuardResult {
  return (
    isObject(value) &&
    DECISIONS.includes(value.decision) &&
    typeof value.inspectionId === "string" &&
    typeof value.summary === "string" &&
    typeof value.unsignedTxXdrHash === "string" &&
    Array.isArray(value.contracts) &&
    value.contracts.every((c) => isObject(c) && typeof c.contractId === "string" && LEVELS.includes(c.level))
  );
}

/** The decision has to follow from what is listed, whatever the server says. */
function agreesWithItself({ decision, contracts, unexpected }: GuardResult): boolean {
  if (contracts.some((c) => c.level === "MISMATCH")) return decision === "BLOCK";
  if (unexpected?.length && decision === "OK") return false;
  if (contracts.length === 0 || contracts.some((c) => c.level === "NONE")) return decision !== "OK";
  return true;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Asks Proofmark about every contract an unsigned transaction touches.
 * Throws a GuardError when the check can't finish, so a failed check can never look like an OK.
 */
export async function inspectTransaction(xdr: string, opts: InspectTransactionOptions): Promise<GuardResult> {
  let status: number;
  let payload: unknown;
  try {
    const response = await fetch(`${opts.apiBase.replace(/\/+$/, "")}/v1/guard/inspect`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        unsignedTxXdr: xdr,
        network: opts.network,
        sourceAccount: opts.sourceAccount,
        demoLabel: opts.demoLabel,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    status = response.status;
    payload = await response.json();
  } catch {
    throw new GuardError("We couldn't reach Proofmark. Try again in a minute.", "UNREACHABLE");
  }

  const body = isObject(payload) ? payload : {};
  if (status < 200 || status > 299) {
    const error = isObject(body.error) ? body.error : {};
    throw new GuardError(
      typeof error.message === "string" && error.message ? error.message : `The check failed (${status}).`,
      typeof error.code === "string" ? error.code : "FAILED",
    );
  }

  const result = body.data;
  if (!isResult(result) || !agreesWithItself(result)) {
    throw new GuardError("Proofmark sent an answer we couldn't read.", "BAD_ANSWER");
  }
  // crypto.subtle is missing on plain http pages. Everywhere else, make sure the answer is about this transaction.
  if (result.network !== opts.network || (globalThis.crypto?.subtle && result.unsignedTxXdrHash !== (await sha256Hex(xdr)))) {
    throw new GuardError("Proofmark answered about a different transaction.", "BAD_ANSWER");
  }
  return result;
}

/** True when there should be no way to sign. */
export function shouldBlock(result: GuardResult): boolean {
  return result.decision === "BLOCK";
}

export type GuardedSignOptions<Signed> = InspectTransactionOptions & {
  /** Your wallet's own signing call. It only runs once the check has passed or the person has accepted the warning. */
  sign: (xdr: string) => Promise<Signed> | Signed;
  /** Shows a WARN or BLOCK to the person. Return true to sign a WARN anyway. A BLOCK is never signed. */
  onWarning: (result: GuardResult) => Promise<boolean> | boolean;
  /**
   * Runs when the transaction calls no contract, such as an ordinary payment, so there is no code to check.
   * Return true to sign it. Without this, guardedSign throws a GuardError with the code NO_CONTRACT_CALL.
   */
  onNoContract?: (xdr: string) => Promise<boolean> | boolean;
};

/** Checks first, then signs. Throws NotSignedError when the transaction wasn't signed. */
export async function guardedSign<Signed>(xdr: string, opts: GuardedSignOptions<Signed>): Promise<Signed> {
  let result: GuardResult;
  try {
    result = await inspectTransaction(xdr, opts);
  } catch (error) {
    const unchecked = error instanceof GuardError && error.code === "NO_CONTRACT_CALL";
    if (unchecked && (await opts.onNoContract?.(xdr)) === true) return opts.sign(xdr);
    throw error;
  }
  if (result.decision !== "OK") {
    const accepted = await opts.onWarning(result);
    if (shouldBlock(result) || accepted !== true) throw new NotSignedError(result);
  }
  return opts.sign(xdr);
}

const NETWORKS: Record<string, InspectTransactionOptions["network"]> = {
  "Test SDF Network ; September 2015": "testnet",
  "Public Global Stellar Network ; September 2015": "mainnet",
};

/**
 * Puts the check inside a wallet's own signing function and keeps its shape, so nothing that calls it has to change.
 * Fits `signTransaction` from Stellar Wallets Kit, Freighter and the Stellar SDK's contract client.
 * The network comes from the `networkPassphrase` each call is made with.
 */
export function guardSigner<Options extends { networkPassphrase?: string }, Signed>(
  signTransaction: (xdr: string, options?: Options) => Promise<Signed> | Signed,
  opts: Omit<GuardedSignOptions<Signed>, "sign" | "network">,
): (xdr: string, options?: Options) => Promise<Signed> {
  return async (xdr, options) => {
    const network = NETWORKS[options?.networkPassphrase ?? ""];
    if (!network) throw new GuardError("Pass the networkPassphrase of Stellar testnet or mainnet.", "UNKNOWN_NETWORK");
    return guardedSign(xdr, { ...opts, network, sign: (checked) => signTransaction(checked, options) });
  };
}
