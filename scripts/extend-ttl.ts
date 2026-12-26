/**
 * Keeps Proofmark's testnet contracts and recorded verdicts on the ledger.
 *
 * Soroban storage expires. Our entries were written with about 7 days left, so
 * without this they lapse a week after each deploy or verdict. Anyone may pay to
 * extend an entry, so this uses a new throwaway account funded by Friendbot and
 * needs none of our keys. It changes expiry only, never contents.
 *
 * Run: pnpm contracts:extend
 */
import { Address, BASE_FEE, Keypair, Networks, Operation, rpc, SorobanDataBuilder, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { CASES, codeKey, instanceKey, RPC_URL, VERDICTS, VERIFIER, verdictKey } from "./check-chain.mjs";

/** About 60 days at 5 seconds a ledger, well under the network's maximum. */
const EXTEND_TO = 1_036_800;
const VERDICTS_CODE = "51421e0590dc7b0a3f75fa53e8c44b1bde3548391ef3f6d2c341fba7e00c553e";
const COPYCAT = { id: "CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV", hash: "2839a0550c66d6c39ba347835aa4d739cf2f2cb40a41a44d1849438425147b80" };
/** Every other code fingerprint our verifier has recorded a verdict for. Add new ones here. */
const RECORDED = [
  VERDICTS_CODE,
  COPYCAT.hash,
  "4991e12fa1721a1399e124b06de51f0379bd79010c4d01d86d0f21f67ae3add9", // first orbit-vault
  "31328050548831f63d2b72e37bcfd0bb7371b7907135755dbe09ed434d755ca9", // Blend pool factory
  "c1f4502a757e25c611f5a159bc1ab0eef64085adac6c68123dca66e87faffbc2", // Blend backstop
  "25fc306065cbb9b05461db78ec259802cb916053ba5b3ab911b0a72dd1a81439", // Reflector feed
];
const DEMO_USDC = "CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX";

const verdictsEntry = (parts: xdr.ScVal[]) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(VERDICTS).toScAddress(),
      key: xdr.ScVal.scvVec(parts),
      durability: xdr.ContractDataDurability.persistent(),
    }),
  );
const parse = (key: string) => xdr.LedgerKey.fromXDR(key, "base64");

export const KEYS: xdr.LedgerKey[] = [
  parse(instanceKey(VERDICTS)),
  parse(codeKey(VERDICTS_CODE)),
  verdictsEntry([xdr.ScVal.scvSymbol("Admin")]),
  verdictsEntry([xdr.ScVal.scvSymbol("Verifier"), new Address(VERIFIER).toScVal()]),
  ...CASES.flatMap(({ id, hash }: { id: string; hash: string }) => [parse(instanceKey(id)), parse(codeKey(hash)), parse(verdictKey(hash))]),
  ...RECORDED.map((hash) => parse(verdictKey(hash))),
  parse(instanceKey(COPYCAT.id)),
  parse(codeKey(COPYCAT.hash)),
  parse(instanceKey(DEMO_USDC)),
];

export function buildExtendTx(account: ConstructorParameters<typeof TransactionBuilder>[0]) {
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setSorobanData(new SorobanDataBuilder().setReadOnly(KEYS).build())
    .addOperation(Operation.extendFootprintTtl({ extendTo: EXTEND_TO }))
    .setTimeout(120)
    .build();
}

async function main() {
  const server = new rpc.Server(RPC_URL);

  const { entries } = await server.getLedgerEntries(...KEYS);
  if (entries.length !== KEYS.length) {
    console.warn(`${KEYS.length - entries.length} of ${KEYS.length} entries weren't found. They may already be archived and need restoring.`);
  }

  const payer = Keypair.random();
  const tx = await server.prepareTransaction(buildExtendTx(await server.requestAirdrop(payer.publicKey())));
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`Stellar refused the transaction: ${sent.hash}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${sent.hash} ended as ${done.status}`);

  const after = await server.getLedgerEntries(...KEYS);
  const soonest = Math.min(...after.entries.map((e) => e.liveUntilLedgerSeq ?? 0));
  const days = ((soonest - after.latestLedger) * 5) / 86_400;
  console.log(`Extended ${after.entries.length} entries. The earliest now expires in about ${days.toFixed(0)} days.`);
  console.log(`https://stellar.expert/explorer/testnet/tx/${sent.hash}`);
}

if (process.argv[1]?.endsWith("extend-ttl.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
