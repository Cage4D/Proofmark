# Proofmark

**Catch the fake contract before it takes a cut.** Before you sign a Stellar transaction, Proofmark tells you whether each contract it touches runs the code its authors published.

Two vaults on testnet ask for the same 10 USDC deposit. One of them quietly keeps 1%. In a wallet they look alike. Proofmark tells them apart, because only one can prove where its code came from.

- **Site:** <https://proofmark-puce.vercel.app>
- **Try it:** [/demo](https://proofmark-puce.vercel.app/demo), with a throwaway testnet account. No wallet needed.

## Check our claims in ten seconds

```sh
node scripts/check-chain.mjs
```

No install, no keys, no Docker, and it doesn't call our API. It reads Stellar testnet directly and checks that `orbit-vault` and our verdict contract run the code we say, hashes that code again on your machine, and reads the verdicts recorded on-chain: two **Rebuilt and matched**, one **Does not match its source**. Needs Node 22.12 or newer.

To check that the evidence our API publishes is what we recorded on-chain: `node scripts/check-evidence.mjs`

To rebuild the source yourself and compare, with Docker: `pnpm install && pnpm rebuild:verify -- --wasm-hash e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`

## How it works

1. You give it an unsigned transaction, or a contract's name, ID or code fingerprint.
2. It simulates the transaction on Stellar and finds **every** contract the call reaches, not only the one you typed, and which assets move where.
3. For each contract's code it looks for proof: we rebuild it from its published source (SEP-58), and we check GitHub's signed build record, signature included (SEP-55).
4. It warns you when money goes to an address the call never names, even if all the code is verified.
5. You get one plain verdict per contract and one decision: sign, think twice, or don't.

Verdicts belong to code, not to addresses. If a contract is upgraded, the new code starts unverified and Proofmark says that it changed.

## Who it's for

- People signing Soroban transactions who want to know what code they are about to trust.
- Wallet and app teams that want that check in front of their signing call, on testnet or mainnet.
- Contract authors who want to refuse unverified code on-chain, or show a badge.

## Use it in your app

```sh
npm install @proofmark/guard
```

```ts
import { guardedSign } from "@proofmark/guard";

const signed = await guardedSign(unsignedXdr, {
  network: "testnet", // or "mainnet"
  apiBase: "https://proofmark-api-y1sp.onrender.com",
  sign: (xdr) => wallet.signTransaction(xdr),
  onWarning: (result) => askThePerson(result.summary, result.contracts),
});
```

It checks first and signs second. It has no dependencies, and a check that can't finish throws instead of passing. Details are in [packages/guard](packages/guard/README.md).

From a Soroban contract, [examples/refuse-unverified](examples/refuse-unverified/src/lib.rs) asks Stellar which code a vault runs right now, then asks our verdict contract about it. Its tests run the exact code of both demo vaults from testnet: it pays into the real one and refuses the copycat.

No code at all: paste a transaction at [/check](https://proofmark-puce.vercel.app/check). It has a real Blend example on testnet and one on mainnet.

## Why not use what's already there?

| Already there | What it leaves open |
|---|---|
| Wallet screens usually show a contract ID and a function | Whether that ID runs its authors' code, and which other contracts the call reaches |
| [Stellar Expert](https://stellar.expert) shows validation on a contract's page (we read it as an extra signal) | You have to go and look, one contract at a time |
| [Sorofy](https://github.com/erdemasik001/Sorofy) rebuilds contracts, records verdicts from several staked verifiers on-chain, and has a [gate](https://sorofy.site/gate/) that blocks a deposit into unverified code before you sign | The gate checks the one contract you're depositing into, not the others the call reaches |
| [Soroban Verifier](https://sv.blocksmith.co/docs/) by 57Blocks rebuilds a contract from its source and publishes the result, with a TypeScript SDK | You ask about a contract, not about a transaction you're about to sign |
| [Blockaid](https://blockaid.io/blog/stellar-bolsters-ecosystem-wide-security-with-blockaid) scans transactions for threats in wallets such as Freighter and Lobstr | Whether each contract runs its published source |

Rebuilding contracts and checking before you sign are not new on Stellar. What Proofmark adds is where it starts: from any unsigned contract call, it finds every contract the call reaches and shows the source proof for each one, together with any payment the call doesn't name. Sorofy is ahead of us on one point: it has several verifiers with money at stake, and we have one.

## What "verified" doesn't mean

Verified means the code matches its published source. It doesn't mean the code is safe, audited or honest. A thief can publish the source of a vault that keeps 1%, and its code would be verified.

That's why the Guard also follows the money. If a Stellar asset goes to an address that isn't yours, isn't in the call's arguments and isn't a contract the call runs, it warns you whatever the code's verdict is. It can't see a theft that happens later: a contract that keeps your deposit and pays the thief in another transaction, or a spending allowance used afterwards.

## Why it's needed

We read 1,000 testnet contracts on 23 Dec 2026. They run 328 different codes. 15 of those codes name a source repo, and 1 carries what a rebuild needs. Count again with `node scripts/sample-proof.mjs` (no install, no keys).

On mainnet, we sample 12 moments across the past week and count the different codes in use. The week moves, so each run gives different numbers. Two runs on 26 Dec 2026:

| | First run | Second run |
|---|---|---|
| Different codes in use | 49 | 34 |
| Name a source repo | 9 | 7 |
| Have a GitHub build record for that exact code | 7 | 5 |
| Carry what a rebuild needs | 1 | 0 |

Count again with `node scripts/sample-mainnet.mjs`. It never calls our API.

**Would the money warning cry wolf?** On 26 Dec 2026 we ran the same rule over 1,444 real mainnet contract calls. 245 of them moved a Stellar asset, across 14 contracts, and 7 of those (3%) paid an address the call doesn't name. All 7 were liquidations, not everyday deposits or swaps. Count again with `pnpm sample:payments`. It never calls our API either.

## Known issues

As of 26 Dec 2026:

- **The hosted API sleeps when idle** (free tier), so the first request after a quiet spell can take about a minute. The site says so while you wait.
- **One key does two jobs.** On testnet the same key issues Demo USDC and receives the copycat's 1%. Verdicts are recorded with a separate key, and the verdict contract's admin is a third key that the API never holds.
- **The Guard only reads contract calls.** Ordinary payments and account changes have no code to check, so it says so instead of giving a verdict. `guardedSign` throws on them unless your app handles them with `onNoContract`.
- **Most contracts have no proof yet,** so the Guard warns about many honest ones too. "Not verified" means nobody has shown proof, not that the contract is bad. The warning also says whether any money goes to an unnamed address.
- **"What it moves" covers Stellar assets.** Tokens with their own custom code aren't included, and the screen says so.
- **A check that can't finish never changes a verdict.** The page keeps the last finished result, with its date, and says that the newer check couldn't finish.

## Unfinished / mocked

- **Prism mock (labelled mock):** `pnpm dev:mock` serves static example responses from `openapi/openapi.yaml` on `127.0.0.1:4010`. Use only for UI work; it is not real verification.
- **SEP-55 signature check:** done with `sigstore`. We check the signature, that it was made by a GitHub workflow in that repo, and that the record names this exact code.
- **Demo browser walkthrough:** the whole golden path was run on the live site on 23 Dec 2026, signed out, with a throwaway account. The Guard returned `WARN` for the copycat and nothing was signed. It returned `OK` for the real vault, and the deposit is the first one under [Testnet IDs](#testnet-ids-and-transactions). On mainnet the Guard is read-only: we tested it on calls to Blend's contracts, and never signed there.
- **GitHub rebuild results:** `rebuild.yml` posts a signed callback when `vars.REBUILD_CALLBACK_URL` and `secrets.REBUILD_CALLBACK_SECRET` are set on the repo. We haven't set them, so on the hosted API the workflow result is picked up by the API's poller instead: it reads the `rebuild-result` artifact and applies it only when the run name, `checkId`, `wasmHash` and `originalHash` all match the queued check. Runs without a `check=` name (for example older runs) are ignored. The mismatch fixture's result was relayed from its `result.json` artifact to the signed callback before the poller existed.

## How to run

The quickest way is the [live demo](https://proofmark-puce.vercel.app/demo). [AGENTS.md](AGENTS.md) has the same steps in short form, plus what a local copy will and won't show.

### Prerequisites

- Node.js 22.12+
- pnpm 10+
- Docker, if you have it: for Postgres, and to rebuild contracts in the pinned Stellar CLI image. Without Docker, setup uses a built-in Postgres (PGlite) and only the local rebuild is missing.

### One start command

```sh
git clone https://github.com/Cage4D/Proofmark.git && cd Proofmark
```

```sh
pnpm run setup && pnpm dev
```

Then open <http://localhost:3000>. Type `run`: plain `pnpm setup` is a different command, built into pnpm.

There is nothing to fill in. `pnpm run setup` installs the packages, starts the database, and creates your own demo on Stellar testnet: a throwaway key funded by the public faucet, and new instances of our contracts made from the code that is already on testnet. The code is identical, so the build proof is too. Then it runs the real checks on a few testnet contracts. `pnpm dev` starts the API (`:4000`) and the site (`:3000`).

The key and the new contract IDs are written to `apps/api/.env`, which git ignores. Every setting is explained in `apps/api/.env.example` and `apps/web/.env.example`.

### Useful commands

```sh
pnpm dev:mock # labelled mock: Prism static examples from openapi/openapi.yaml (:4010)
pnpm demo:setup # create your own demo contracts on testnet, if setup could not
pnpm dev:api # NestJS API (:4000), when the database is already running
pnpm dev:web # Next.js web (:3000, or set PORT)
pnpm lint # everything: API, web, Guard, scripts
pnpm test # workspace tests (API, web, Guard + contract tests)
pnpm typecheck # workspace typecheck
pnpm build # workspace builds
pnpm contracts:test # cargo test across all three contracts and the example
pnpm contracts:deploy # build + upload wasm, deploy to testnet, allowlist the verifier
pnpm contracts:extend # keep contracts and verdicts from expiring on testnet (no keys needed)
pnpm contracts:deploy -- --only=vault # redeploy only orbit-vault from contracts/orbit-vault/target/.../orbit_vault.wasm
pnpm rebuild:verify -- --wasm-hash <64-hex> # standalone SEP-58 rebuild in local Docker + hash compare
pnpm worker:rebuild -- --check <checkId> # run a queued SEP58_REBUILD check and POST the signed callback
```

To use the mock instead of the real API:

```sh
pnpm dev:mock
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4010 pnpm dev:web
```

## API surface

Base path `/v1`. `openapi/openapi.yaml` is authoritative.

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/health` | Whether the API, its database and Stellar are answering |
| GET | `/v1/lookup?q=` | Resolve name / contract ID / wasm hash |
| GET | `/v1/contracts/:network/:id` | Contract detail + verdict |
| POST | `/v1/contracts/:network/:id/verify` | Re-run the verification pipeline |
| GET | `/v1/wasm/:network/:hash` | Wasm detail + checks |
| POST | `/v1/guard/inspect` | Check every contract a tx touches |
| POST | `/v1/guard/inspections/:id/submitted` | Record a signed tx outcome |
| GET | `/v1/activity` | Recent verdicts/activity feed |
| GET | `/v1/stats` | Codes checked, codes with proof, Guard decisions in 24 hours |
| GET | `/v1/demo/config` | Demo contract IDs and network addresses |
| POST | `/v1/demo/fund` | Send 100 Demo USDC to the demo account |
| POST | `/v1/internal/rebuild-callback` | Rebuild runner callback (HMAC `x-proofmark-signature`) |
| GET | `/v1/badge/:network/:id.svg` | Verification badge |
| POST | `/v1/admin/reseed` | Run the seed checks again (`x-admin-token`) |

## Testnet IDs and transactions

| What | ID |
|---|---|
| `orbit-vault` | `CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` |
| `orbit-vault-copycat` | `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV` |
| `proofmark-verdicts` | `CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O` |
| Demo USDC | `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX` |
| **Rebuilt and matched** recorded for `orbit-vault`, 26 Dec 2026 | [`e6374b33…de0a65`](https://stellar.expert/explorer/testnet/tx/e6374b3310528b573082c59867514d716324f29469e850bd2a26bdc363de0a65) |
| **Rebuilt and matched** recorded for `proofmark-verdicts` itself | [`43623b5b…694665`](https://stellar.expert/explorer/testnet/tx/43623b5bd43ec879681613293978e6b11062ab988da56f3cddd854a055694665) |
| **Does not match its source** recorded for our test fixture | [`6e14efcf…7fc242`](https://stellar.expert/explorer/testnet/tx/6e14efcf26355e116574107ca20e0460206c0a46c8eba8246edbfdbf3f7fc242) |
| 10 USDC deposited on the live demo after the Guard passed it | [`f2eaaf0c…caf3e0`](https://stellar.expert/explorer/testnet/tx/f2eaaf0c1337d11570d83813ee9ad82ccc028f8bec13f2476b1642f38ecaf3e0) |

There's no copycat deposit in this table: the Guard flagged it and we pressed **Don't sign**. Anyone can still choose to sign one in the demo, so the live feed may show some. Each new check writes a new record, so the [contract page](https://proofmark-puce.vercel.app/c/testnet/CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN) links the latest one.

[docs/proof.md](docs/proof.md) has the full trail: source archive, build image, GitHub record, every rebuild, older transactions, and how we made the mismatch.

## Repo layout

```text
apps/api NestJS API (Prisma/Postgres, Stellar RPC + Horizon)
apps/web Next.js web app
packages/shared Shared Zod schemas/types (dual CJS + types build)
packages/guard @proofmark/guard — before-you-sign check
openapi/ OpenAPI contract (source of truth)
docs/ how it is built, the proof trail, the design system
contracts/ Soroban contracts: verdicts, orbit-vault, orbit-vault-copycat
examples/ a contract that refuses unverified code
scripts/ deploy, SEP-58 rebuild runner/worker, source-archive, registry-publish helpers
.github/workflows/ ci, rebuild (SEP-58 verifier), release-orbit-vault (builds our contracts with full SEP-55 + SEP-58 proof)
```

[docs/architecture.md](docs/architecture.md) explains how the parts fit together and the rules the code keeps.

## Deploying

- **API and Postgres (Render):** create a Blueprint from `render.yaml`. Set `PUBLIC_API_URL` to the service's own `https://` address. In production the API refuses to start with a localhost address, because that URL is written into every on-chain verdict.
- **Web (Vercel):** set `NEXT_PUBLIC_API_BASE_URL` to the API's address, not the site's own, then redeploy.
- **Rebuild results (GitHub):** set the repo variable `REBUILD_CALLBACK_URL` to `<api>/v1/internal/rebuild-callback` and the secret `REBUILD_CALLBACK_SECRET` to the same value as the API. When `REBUILD_CALLBACK_URL` is not set, the API polls the workflow run and applies the uploaded `rebuild-result` artifact (`result.json`) itself every 60 s. `REBUILD_POLL_INTERVAL_MS` overrides the interval.
- **Expiry:** Soroban storage lapses about 7 days after each deploy or verdict. Run `pnpm contracts:extend` to push it to about 60 days.

## Notes

- Testnet only for signing flows and on-chain verdicts. Mainnet is read-only lookup, and mainnet verdicts are not written on-chain.
- Never commit secrets. Never log `VERIFIER_SECRET` or `DEMO_ISSUER_SECRET`.
- If code and API spec disagree, update `openapi/openapi.yaml` first.
- No invented verdicts: a contract with no positive proof resolves to `NONE`, not a guess.

## Authors

- [Cage4D](https://github.com/Cage4D)
- Agboola Olamidipupo

## Licence

[MIT](LICENSE)
