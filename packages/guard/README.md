# @proofmark/guard

Check every contract a Stellar transaction touches, before anyone signs it. No dependencies. Works in browsers and in Node 20 or newer.

```sh
npm install @proofmark/guard
```

```ts
import { guardedSign } from "@proofmark/guard";

const signed = await guardedSign(unsignedXdr, {
  network: "testnet", // or "mainnet"
  apiBase: "https://proofmark-api-oahe.onrender.com",
  sign: (xdr) => wallet.signTransaction(xdr),
  onWarning: (result) => askThePerson(result.summary, result.contracts),
});
```

`guardedSign` checks first and signs second:

| Decision | What it means | What happens |
|---|---|---|
| `OK` | Every contract is verified or built into Stellar | It signs |
| `WARN` | A contract has no build proof, or money goes to an address the call doesn't name | It calls `onWarning`, and signs only if that returns `true` |
| `BLOCK` | A contract isn't its published source | It calls `onWarning`, and never signs |

## Put it inside your wallet connection

New in 0.2.0. `guardSigner` wraps a wallet's own signing function and keeps its shape, so the rest of your app doesn't change. It fits `signTransaction` from Stellar Wallets Kit, Freighter and the Stellar SDK's contract client.

```ts
import { guardSigner } from "@proofmark/guard";

const signTransaction = guardSigner(
  (xdr, options) => wallet.signTransaction(xdr, options),
  {
    apiBase: "https://proofmark-api-oahe.onrender.com",
    onWarning: (result) => askThePerson(result.summary, result.contracts),
    onNoContract: () => true, // ordinary payments have no code to check
  },
);
```

The network comes from the `networkPassphrase` in each call's options.

## Good to know

If you don't sign through the wrapper, call `inspectTransaction(xdr, { network, apiBase })` and use the result yourself.

- A check that can't finish throws a `GuardError`. It never turns into an `OK`.
- An answer is refused if it's about another transaction or network, or if its decision doesn't follow from the contracts it lists.
- `result.moves` lists the Stellar assets that change hands when the transaction is simulated. Tokens with their own custom code aren't included.
- `result.unexpected` lists the moves that pay an address the call doesn't name: not the signer, not in the call's arguments, and not a contract the call runs. They turn an `OK` into a `WARN`, even when all the code is verified.
- A transaction that calls no contract, such as an ordinary payment, throws a `GuardError` with the code `NO_CONTRACT_CALL`. Return `true` from `onNoContract` to sign those.
- The check gives up after 30 seconds. Our hosted API runs on a free server that sleeps when idle and can take about a minute to wake, so call `GET /v1/health` when your app opens, or set `timeoutMs`.
- Only the unsigned transaction is sent. Keys never leave your app.

Verified means the code matches its published source. It doesn't mean the code is safe or audited.
