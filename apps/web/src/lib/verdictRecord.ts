import { VERDICT_CONTRACT_ID } from "./links";
import type { VerdictState } from "./verdict";

const RPC_URL = "https://soroban-testnet.stellar.org";
const VERIFIER = "GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA";
const LEVELS: VerdictState[] = ["NONE", "ATTESTED", "MATCHED", "MISMATCH"];

/** The verdict our contract holds for this code right now, read straight from Stellar testnet instead of our API. */
export async function readVerdictRecord(codeHash: string): Promise<VerdictState | null> {
  const { Address, Contract, rpc, scValToNative, xdr } = await import("@stellar/stellar-sdk");
  const key = xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol("Verdict"),
    xdr.ScVal.scvBytes(Buffer.from(codeHash, "hex")),
    new Address(VERIFIER).toScVal(),
  ]);
  const entryKey = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Contract(VERDICT_CONTRACT_ID).address().toScAddress(),
    key,
    durability: xdr.ContractDataDurability.persistent(),
  }));
  const { entries } = await new rpc.Server(RPC_URL).getLedgerEntries(entryKey);
  if (!entries[0]) return null;
  const { level } = scValToNative(entries[0].val.contractData().val()) as { level: number };
  return LEVELS[level] ?? null;
}
