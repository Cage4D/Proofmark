import type { TokenMove } from "@proofmark/shared";
import * as StellarSdk from "@stellar/stellar-sdk";

const DECIMALS = 7; // every asset issued on Stellar itself has seven

type Call = { fn: string; args: unknown[] };

function read(value: StellarSdk.xdr.ScVal): unknown {
  try {
    return StellarSdk.scValToNative(value);
  } catch {
    return null;
  }
}

function formatUnits(units: bigint): string {
  const digits = units.toString().padStart(DECIMALS + 1, "0");
  const cents = digits.slice(-DECIMALS).replace(/0+$/, "");
  return digits.slice(0, -DECIMALS) + (cents ? `.${cents}` : "");
}

/** The amount alone, or `{ amount, to_muxed_id }` when the receiver has a muxed address. */
function readAmount(data: unknown): bigint | null {
  const amount = data && typeof data === "object" && "amount" in data ? data.amount : data;
  return typeof amount === "bigint" && amount > 0n ? amount : null;
}

/** "native" or "USDC:G…". Null unless `contractId` really is that asset's contract, so a lookalike token can't borrow the name. */
function readAsset(name: unknown, contractId: string, passphrase: string): StellarSdk.Asset | null {
  if (typeof name !== "string") return null;
  try {
    const [code, issuer] = name.split(":");
    const asset = name === "native" ? StellarSdk.Asset.native() : new StellarSdk.Asset(code, issuer);
    return asset.contractId(passphrase) === contractId ? asset : null;
  } catch {
    return null;
  }
}

/** A muxed address (M…) is a label on an ordinary account, so compare the account itself. */
function baseAddress(id: string): string {
  return StellarSdk.StrKey.isValidMed25519PublicKey(id)
    ? StellarSdk.MuxedAccount.fromAddress(id, "0").baseAccount().accountId()
    : id;
}

/** Every address written in a call's arguments, however deep: what the person was asked to agree to. */
export function namedAddresses(args: StellarSdk.xdr.ScVal[]): string[] {
  return args.flatMap((arg) => {
    switch (arg.switch().name) {
      case "scvAddress": return [StellarSdk.Address.fromScVal(arg).toString()];
      case "scvString": return [arg.str().toString()];
      case "scvVec": return namedAddresses(arg.vec() ?? []);
      case "scvMap": return namedAddresses((arg.map() ?? []).flatMap((entry) => [entry.key(), entry.val()]));
      default: return [];
    }
  });
}

/**
 * The moves that pay someone the person was never told about. `known` holds the signer, the addresses
 * the call names and the contracts it runs. Proof of source can't catch this: code that skims a fee can be published too.
 */
export function unexpectedMoves(moves: TokenMove[], known: Iterable<string>): TokenMove[] {
  const expected = new Set([...known].map(baseAddress));
  return moves.filter((move) => move.to !== null && !expected.has(baseAddress(move.to)));
}

/**
 * What a simulated transaction moves, from the events of the asset contracts built into Stellar.
 * Tokens with their own custom code are left out: such a contract can announce any transfer it likes.
 */
export function readTokenMoves(events: StellarSdk.xdr.DiagnosticEvent[], passphrase: string): TokenMove[] {
  const moves: TokenMove[] = [];
  const lastCall = new Map<string, Call>();

  for (const diagnostic of events) {
    if (!diagnostic.inSuccessfulContractCall()) continue;
    const event = diagnostic.event();
    const body = event.body().v0();
    const topics = body.topics().map(read);

    if (event.type().name === "diagnostic") {
      if (topics[0] !== "fn_call" || !(topics[1] instanceof Uint8Array)) continue;
      const args = read(body.data());
      lastCall.set(StellarSdk.StrKey.encodeContract(Buffer.from(topics[1])), {
        fn: String(topics[2]),
        args: Array.isArray(args) ? args : [args],
      });
      continue;
    }

    const rawId = event.contractId();
    if (event.type().name !== "contract" || !rawId) continue;
    const contractId = StellarSdk.StrKey.encodeContract(rawId as unknown as Buffer);
    const kind = topics[0];
    if (kind !== "transfer" && kind !== "burn" && kind !== "mint") continue;
    const asset = readAsset(topics.at(-1), contractId, passphrase);
    const amount = readAmount(read(body.data()));
    if (!asset || amount === null) continue;

    // Paying an asset's issuer is reported as a burn, and being paid by it as a mint. The call names the other side.
    const call = lastCall.get(contractId);
    const [callFrom, callTo] = call?.fn === "transfer" ? call.args : [];
    const from = kind === "mint" ? callFrom : topics[1];
    const to = kind === "burn" ? callTo : kind === "mint" ? topics[1] : topics[2];
    moves.push({
      asset: asset.isNative() ? "XLM" : asset.getCode(),
      issuer: asset.isNative() ? null : asset.getIssuer(),
      amount: formatUnits(amount),
      from: typeof from === "string" ? from : null,
      to: typeof to === "string" ? to : null,
    });
  }
  return moves;
}
