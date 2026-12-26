import type { Network } from "@proofmark/shared";

/** Where the search box leaves a pasted transaction for the check page. It's too long for a link. */
const HANDOFF_KEY = "proofmark.check.xdr";

/** An envelope in base64 starts with its type, so it begins with "AAAA". Nothing else people search for is this long. */
export const looksLikeTransaction = (input: string) => /^AAAA[A-Za-z0-9+/=\s]{100,}$/.test(input.trim());

export function handOffTransaction(xdr: string) {
  try { sessionStorage.setItem(HANDOFF_KEY, xdr.trim()); } catch { /* the page opens empty */ }
}

export function takeHandedOffTransaction(): string {
  try {
    const xdr = sessionStorage.getItem(HANDOFF_KEY) ?? "";
    sessionStorage.removeItem(HANDOFF_KEY);
    return xdr;
  } catch {
    return "";
  }
}

export type TransactionExample = { label: string; network: Network; contractId: string; call: string; about: string; of?: string };

/** Real contracts that aren't ours. Each call only reads, so it moves nothing. */
export const TRANSACTION_EXAMPLES: TransactionExample[] = [
  {
    label: "Blend on testnet",
    network: "testnet",
    contractId: "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA",
    call: "pool_data",
    of: "CC2QL3AXJVLX6YVQJGMVWH6EDVWU2EZBA5M33XFGKQCKRNCUFPIX7DR7",
    about: "asks Blend's backstop about one of its lending pools",
  },
  {
    label: "Blend on mainnet",
    network: "mainnet",
    contractId: "CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7",
    call: "pool_data",
    of: "CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD",
    about: "asks Blend's backstop about one of its lending pools, and touches a second contract on the way",
  },
];

// Nobody signs an example, so it comes from the all-zero account.
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export async function buildExample({ network, contractId, call, of }: TransactionExample): Promise<string> {
  const { Account, Address, BASE_FEE, Contract, Networks, TransactionBuilder } = await import("@stellar/stellar-sdk");
  return new TransactionBuilder(new Account(NOBODY, "0"), {
    fee: BASE_FEE,
    networkPassphrase: network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET,
  })
    .addOperation(new Contract(contractId).call(call, ...(of ? [new Address(of).toScVal()] : [])))
    .setTimeout(0)
    .build()
    .toXDR();
}

/** The account a transaction acts for, so results can say "your account". Undefined when it can't be read. */
export async function readSourceAccount(xdr: string, network: Network): Promise<string | undefined> {
  const { FeeBumpTransaction, Networks, TransactionBuilder } = await import("@stellar/stellar-sdk");
  try {
    const parsed = TransactionBuilder.fromXDR(xdr, network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET);
    return parsed instanceof FeeBumpTransaction ? parsed.innerTransaction.source : parsed.source;
  } catch {
    return undefined;
  }
}
