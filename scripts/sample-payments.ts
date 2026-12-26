/**
 * How often would the Guard's "this call doesn't name that address" warning fire on real mainnet traffic?
 * Uses the same rule as the API, needs no keys and never calls the Proofmark API.
 *
 * Run: pnpm sample:payments
 *
 * Reads contract calls that succeeded at 60 moments spread over the past week. The Guard sees a call
 * before it is signed; this looks at the events the same kind of call left behind.
 */
import * as StellarSdk from "@stellar/stellar-sdk";
import { namedAddresses, readTokenMoves, unexpectedMoves } from "../apps/api/src/domain/token-moves";

const RPC_URL = process.env.MAINNET_RPC_URL ?? "https://mainnet.sorobanrpc.com";
const PASSPHRASE = StellarSdk.Networks.PUBLIC;
const MOMENTS = 60;
const PER_MOMENT = 200;
const GAP_MS = 600; // a public server, so don't ask for everything at once

const { Address, TransactionBuilder, xdr } = StellarSdk;
const server = new StellarSdk.rpc.Server(RPC_URL, { timeout: 20_000 });

type Sample = { contractId: string; fn: string; moves: number; unexpected: number };

function readCall(row: StellarSdk.rpc.Api.TransactionInfo): Sample | null {
  const parsed = TransactionBuilder.fromXDR(row.envelopeXdr.toXDR("base64"), PASSPHRASE);
  const tx = "innerTransaction" in parsed ? parsed.innerTransaction : parsed;
  const [op] = tx.operations;
  if (tx.operations.length !== 1 || op.type !== "invokeHostFunction") return null;
  if (op.func.switch().name !== "hostFunctionTypeInvokeContract") return null;

  const call = op.func.invokeContract();
  const footprint = tx.toEnvelope().v1().tx().ext().sorobanData().resources().footprint();
  const contracts = [...footprint.readOnly(), ...footprint.readWrite()].flatMap((key) =>
    key.switch().name === "contractData" && key.contractData().key().switch().name === "scvLedgerKeyContractInstance"
      ? [Address.fromScAddress(key.contractData().contract()).toString()]
      : [],
  );
  const events = row.events.contractEventsXdr.flat().map((event) => new xdr.DiagnosticEvent({ inSuccessfulContractCall: true, event }));
  const moves = readTokenMoves(events, PASSPHRASE);
  const known = [tx.source, op.source ?? tx.source, ...namedAddresses(call.args()), ...contracts];
  return {
    contractId: Address.fromScAddress(call.contractAddress()).toString(),
    fn: call.functionName().toString(),
    moves: moves.length,
    unexpected: unexpectedMoves(moves, known).length,
  };
}

async function main() {
  const { oldestLedger, latestLedger } = await server.getHealth();
  const step = Math.floor((latestLedger - oldestLedger) / (MOMENTS + 1));
  let failed = 0;
  const pages = await Promise.all(
    Array.from({ length: MOMENTS }, async (_, i) => {
      await new Promise((resolve) => setTimeout(resolve, i * GAP_MS));
      try {
        const page = await server.getTransactions({ startLedger: oldestLedger + step * (i + 1), pagination: { limit: PER_MOMENT } });
        return page.transactions.filter((row) => row.status === "SUCCESS");
      } catch {
        failed += 1;
        return [];
      }
    }),
  );

  const calls = pages.flat().flatMap((row) => readCall(row) ?? []);
  const paying = calls.filter((call) => call.moves > 0);
  const flagged = paying.filter((call) => call.unexpected > 0);
  const count = (list: Sample[]) => new Set(list.map((call) => call.contractId)).size;

  console.log(`Mainnet, ${MOMENTS - failed} of ${MOMENTS} moments between ledgers ${oldestLedger} and ${latestLedger}, read on ${new Date().toISOString().slice(0, 10)}`);
  console.log(`${calls.length} contract calls, ${paying.length} of them move a Stellar asset (${count(paying)} contracts)`);
  console.log(`  ${flagged.length} pay an address the call doesn't name (${count(flagged)} contracts)`);
  for (const line of new Set(flagged.map((call) => `    ${call.contractId} ${call.fn}`))) console.log(line);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
