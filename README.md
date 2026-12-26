# Proofmark

**Catch the fake contract before it takes a cut.** Before you sign a Stellar transaction, Proofmark tells you whether each contract it touches runs the code its authors published.

Two vaults on testnet ask for the same 10 USDC deposit. One of them quietly keeps 1%. In a wallet they look alike. Proofmark tells them apart, because only one can prove where its code came from.

- **Site:** <https://proofmark-puce.vercel.app>
- **Try it:** [/demo](https://proofmark-puce.vercel.app/demo), with a throwaway testnet account. No wallet needed.

## Check our claims in ten seconds

```sh
node scripts/check-chain.mjs
```

No install, no keys, no Docker, and it doesn't call our API. It reads Stellar testnet directly and checks that `orbit-vault` runs the code we say, hashes that code again on your machine, and reads the verdicts recorded on-chain: one **Rebuilt and matched**, one **Does not match its source**. Needs Node 22.12 or newer.

To rebuild the source yourself and compare, with Docker: `pnpm install && pnpm rebuild:verify -- --wasm-hash e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`

## How it works

1. You give it an unsigned transaction, or a contract's name, ID or code fingerprint.
2. It simulates the transaction on Stellar and finds **every** contract the call reaches, not only the one you typed, and which assets move where.
3. For each contract's code it looks for proof: we rebuild it from its published source (SEP-58), and we check GitHub's signed build record, signature included (SEP-55).
4. You get one plain verdict per contract and one decision: sign, think twice, or don't.

Verdicts belong to code, not to addresses. If a contract is upgraded, the new code starts unverified and Proofmark says that it changed.

## Who it's for

- People signing Soroban transactions who want to know what code they are about to trust.
- Wallet and app teams that want that check in front of their signing call, on testnet or mainnet.
- Contract authors who want to refuse unverified code on-chain, or show a badge.

## Use it in your app

```sh
npm install https://proofmark-puce.vercel.app/proofmark-guard-0.1.0.tgz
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

It checks first and signs second. It has no dependencies, and a check that can't finish throws instead of passing. Details are in [packages/guard](packages/guard/README.md).

From a Soroban contract, [examples/refuse-unverified](examples/refuse-unverified/src/lib.rs) asks Stellar which code a vault runs right now, then asks our verdict contract about it. Its tests run the exact code of both demo vaults from testnet: it pays into the real one and refuses the copycat.

No code at all: paste a transaction at [/check](https://proofmark-puce.vercel.app/check). It has a real Blend example on testnet and one on mainnet.

## Why not use what's already there?

| Already there | What it leaves open |
|---|---|
| Wallet screens usually show a contract ID and a function | Whether that ID runs its authors' code, and which other contracts the call reaches |
| [Stellar Expert](https://stellar.expert) shows validation on a contract's page (we read it as an extra signal) | You have to go and look, one contract at a time |
| Rebuild tools compare one contract with its source | They need a contract in hand, not a transaction you're about to sign |
| Threat scanners look for known bad behaviour | Whether a contract nobody has reported yet runs its published source |

Proofmark starts from the transaction.

## Why it's needed

We read 1,000 testnet contracts on 23 Dec 2026. They run 328 different codes. 15 of those codes name a source repo, and 1 carries what a rebuild needs. Count again with `node scripts/sample-proof.mjs` (no install, no keys). 

On mainnet, we took 12 moments across the week before 26 Dec 2026 and found 49 different codes in use. 9 name a source repo, 7 have a GitHub build record for that exact code, and 1 carries what a rebuild needs. Count again with `node scripts/sample-mainnet.mjs`. It never calls our API.

## Known issues

As of 26 Dec 2026:

- **The hosted API sleeps when idle** (free tier), so the first request after a quiet spell can take about a minute. The site says so while you wait.
- **Our verdict contract isn't verified itself.** `proofmark-verdicts` was deployed before we had the proof workflow, so its own page says **Not verified**. Its source and tests are in `contracts/verdicts`.
- **One key does several jobs.** On testnet the same key administers the verdict contract, records verdicts and issues Demo USDC.
- **"What it moves" covers Stellar assets.** Tokens with their own custom code aren't included, and the screen says so.
- **A check that can't finish never changes a verdict.** It shows as "Couldn't finish".

## What works now

- **Web app** (Next.js): home and search, contract and code pages, check any transaction (testnet and mainnet), demo (throwaway account or a real wallet), Guard panel, docs and how pages.
- **API** (NestJS + Prisma/Postgres): lookup, contract/wasm detail, verify, guard inspect/submitted, activity, demo config/fund, rebuild callback, badge, admin reseed.
- **SEP-58 rebuild runner** (`scripts/rebuild.ts`): fetches the Wasm from Stellar RPC, validates its `contractmetav0` metadata against SEP-58, requires a single-architecture digest-pinned `docker.io/stellar/stellar-cli` image, downloads and hash-checks `source_uri`, rebuilds from the extracted archive mounted at `/source` in that image, and compares SHA-256 with the on-chain hash. It runs in GitHub Actions (`.github/workflows/rebuild.yml`) or locally with Docker (`pnpm worker:rebuild --check <id>`, `pnpm rebuild:verify -- --wasm-hash <hex>`), and posts a signed result to `/v1/internal/rebuild-callback`.
- **Proof for `orbit-vault`:** the live site shows **MATCHED** ("Verified: rebuilt and matched") with repo, commit, build image, both hashes, source archive fingerprint and the transaction that recorded it. See [Proof for `orbit-vault`](#proof-for-orbit-vault).
- **Mainnet lookups:** search finds mainnet contracts by contract ID or code fingerprint, read-only. Registry names are looked up on testnet only.
- **Shared contract**: `openapi/openapi.yaml` is the source of truth; shared Zod schemas in `packages/shared`.
- **Contracts** (Rust/Soroban, unit-tested):
  - `proofmark-verdicts` — admin allowlist, `record`, `get`, `require_level`, events, persistent TTL.
  - `orbit-vault` — demo vault the honest flow verifies.
  - `orbit-vault-copycat` — same surface, skims 1% of deposits to a fixed address (the dishonest case).

## Unfinished / mocked

- **Prism mock (labelled mock):** `pnpm dev:mock` serves static example responses from `openapi/openapi.yaml` on `127.0.0.1:4010`. Use only for UI work; it is not real verification.
- **SEP-55 signature check:** done with `sigstore`. We check the signature, that it was made by a GitHub workflow in that repo, and that the record names this exact code.
- **Demo browser walkthrough:** the whole golden path was run on the live site on 23 Dec 2026, signed out, with a throwaway account. The Guard returned `WARN` for the copycat and nothing was signed. It returned `OK` for the real vault, and the deposit is the first one under [Testnet IDs](#testnet-ids--tx-hashes). On mainnet the Guard is read-only: we tested it on calls to Blend's contracts, and never signed there.
- **`@proofmark/guard` is not in the npm registry.** It installs from our site with the command above.
- **GitHub rebuild results:** `rebuild.yml` posts a signed callback when `vars.REBUILD_CALLBACK_URL` and `secrets.REBUILD_CALLBACK_SECRET` are set on the repo. Our GitHub account cannot edit repo secrets/variables, so on the hosted API the workflow result is picked up by the API's poller instead: it reads the `rebuild-result` artifact and applies it only when the run name, `checkId`, `wasmHash` and `originalHash` all match the queued check. Runs without a `check=` name (for example older runs) are ignored. The mismatch fixture's result was relayed from its `result.json` artifact to the signed callback before the poller existed.

## How to run

The quickest way is the [live demo](https://proofmark-puce.vercel.app/demo). [AGENTS.md](AGENTS.md) has the same steps in short form, plus what a local copy will and won't show.

### Prerequisites

- Node.js 22.12+
- pnpm 10+
- Docker (for Postgres; and for the SEP-58 rebuild runner, which pulls the pinned Stellar CLI image)

### Environment

```sh
cp apps/api/.env.example apps/api/.env
```

Key vars (no secrets committed): `DATABASE_URL`, `STELLAR_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, `HORIZON_URL`, `DEMO_ISSUER_SECRET`, `DEMO_VAULT_ID`, `DEMO_COPYCAT_ID`, `DEMO_TOKEN_ID`, `GITHUB_TOKEN`, `REBUILD_REPO`, `REBUILD_CALLBACK_SECRET`, `VERDICTS_CONTRACT_ID`, `VERIFIER_SECRET`.

Then add our public testnet contract IDs, so that searching for `orbit-vault` by name works:

```sh
cat >> apps/api/.env <<'EOF'
VERDICTS_CONTRACT_ID=CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC
DEMO_VAULT_ID=CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN
DEMO_COPYCAT_ID=CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV
DEMO_TOKEN_ID=CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX
EOF
```

**With no secrets filled in**, the API and web app start, and search, contract pages and verdicts work against real testnet data. The `/demo` deposit does not: it needs a testnet key that can send Demo USDC, and we don't publish ours. To run it locally, deploy your own copies with `pnpm contracts:deploy` (it needs `STELLAR_SOURCE_SECRET` and `DEMO_ISSUER_ADDRESS` in a root `.env.local`, and the contracts built to Wasm), then put the IDs it writes and your testnet `DEMO_ISSUER_SECRET` in `apps/api/.env`.

The web app needs no env file. Its options are in `apps/web/.env.example`.

### One start command (real API + web)

```sh
pnpm run setup && pnpm dev
```

Type `run`: plain `pnpm setup` is a different command, built into pnpm. `pnpm run setup` installs deps, starts Postgres, builds `@proofmark/shared`, generates the Prisma client, pushes the schema, and runs the real checks on a few testnet contracts. `pnpm dev` starts the API (`:4000`) and web (`:3000`).

### Useful commands

```sh
pnpm dev:mock # labelled mock: Prism static examples from openapi/openapi.yaml (:4010)
pnpm dev:api # NestJS API (:4000)
pnpm dev:web # Next.js web (:3000)
pnpm lint # web app lint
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

## Testnet IDs / tx hashes

- `proofmark-verdicts` contract: `CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC` (wasm `51421e05…c553e`)
- `orbit-vault` contract: `CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` (wasm `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`)
- `orbit-vault-copycat` contract: `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV` (wasm `2839a055…147b80`)
- Demo USDC SAC: `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX`
- Verifier allowlist tx (`add_verifier`): `2233fae3173aa5c9910d9184dca9925ba81a518db9644bb377fbedad0b61971f`
- Verdict record tx (`orbit-vault`, `MATCHED`, 23 Dec: `5f3d65f0c35c3df1ca47cd9b45461789bbbf0e66f0fc5e85a0ddb817be95ea81`, recorded 23 Dec 2026 by the hosted API after the rebuild poller applied the GitHub run result). Each new check writes a new record, so the [contract page](https://proofmark-puce.vercel.app/c/testnet/CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN) links the latest one
- Verdict record tx (`orbit-vault`, `ATTESTED`, intermediate — superseded): `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89`
- Verdict record tx (`orbit-vault`, `MATCHED`, 20 Dec, superseded): `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc`
- Verdict record tx (`orbit-vault`, `NONE`, 23 Dec, overwritten later the same day by a `MATCHED` record): `8919266bb2ec5d92d8b6085c7ae0d7c6a13b33e1585e8e53a469ec421b3d6780`
- Verdict record tx (mismatch fixture, `MISMATCH`): `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4`
- Real deposit tx: `f2eaaf0c1337d11570d83813ee9ad82ccc028f8bec13f2476b1642f38ecaf3e0` (successful, on the current vault contract `CD7MG…NJYN`, 10 USDC, ledger 6406329, 2026-12-23T19:48:23Z, signed on the live [/demo](https://proofmark-puce.vercel.app/demo) with a throwaway account after the Guard returned `OK`)
- Earlier deposit tx: `6293b106279a8cf2ace69664c4f1c40216d1396629ea06b2955fafbcc60a44cd` (successful, on the *previous* vault contract `CCVEP…D7`, 10 USDC, 2026-12-20T20:56:56Z, signed in `/demo` with a throwaway account)
- Copycat deposit attempt tx: none — the Guard returned `WARN` ("Orbit Vault (copycat, for the demo) isn't verified") and **Don't sign** was clicked, so nothing was signed or submitted.
- Previous `orbit-vault` deployment (kept on testnet, no build metadata, verdict `NONE`): contract `CCVEPGCJBJMZU3M5G564PYKGD5IURF4G4PHEDVHZF6L6XJCHS6OR23D7`, wasm `4991e12f…e3add9`. Its verdict record tx: `e766919572dd96ce7c141d454c2786e935e1c1f91d78ab497328937926ceb320`.

## Proof for `orbit-vault`

The contract, its code and every transaction below are on Stellar testnet. Compare them with `GET /v1/contracts/testnet/CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` or on stellar.expert.

- **Contract:** `CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` (demo USDC token in constructor).
- **Wasm:** `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`, 2,518 bytes.
- **Build image (`bldimg`):** `docker.io/stellar/stellar-cli:30.1.0@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5` (amd64 single-architecture manifest; toolchain `1.100.1-x86_64-unknown-linux-gnu`).
- **Source archive (`source_uri`):** <https://github.com/Cage4D/Proofmark/releases/download/source-archive/source.tar.gz>
- **Source archive fingerprint (`source_sha256`):** `84d0f996ce9cc53c78f4babb7c104d698beef0f87e4fafe8b3623d6f23a8b4e7` (`git archive HEAD:contracts/orbit-vault`, top-level dir `orbit-vault/`, created from commit `f33a4ce`; the contract sources are unchanged in later commits).
- **Source repo (`source_repo`):** `github:Cage4D/Proofmark`.
- **Recorded build fields:** `bldopt: --locked`. The Wasm's `contractmetav0` carries `rsver`, `rssdkver`, `cliver`, `source_repo`, `bldimg`, `source_sha256`, `source_uri`, `bldopt`.
- **SEP-55 GitHub attestation:** `actions/attest-build-provenance` in [release-orbit-vault.yml run 50688281055](https://github.com/Cage4D/Proofmark/actions/runs/50688281055) — subject digest `sha256:e866b142…e384f6`, commit `5216fb47ab590c01f368447c728067e16be55ffc`.
- **SEP-58 rebuilds that produced the identical hash `e866b142…e384f6`:**
  1. `release-orbit-vault.yml` run `50688281055` (GitHub runner, pinned image).
  2. Local Docker rebuild via `pnpm worker:rebuild --check cmxwf56dt0006mff1eapd908n` (callback accepted over the signed endpoint).
  3. GitHub `rebuild.yml` run [50690643191](https://github.com/Cage4D/Proofmark/actions/runs/50690643191) (`rebuild-result` artifact: `PASSED`, original = rebuilt).
  4. GitHub `rebuild.yml` run [51442085605](https://github.com/Cage4D/Proofmark/actions/runs/51442085605) on 23 Dec 2026 (`check=cmy0n8ltl0009iv3gkiw042bk`, `wasm=e866b142…e384f6`), dispatched by the hosted API and applied by its rebuild poller (`PASSED`, original = rebuilt). This run produced the 23 Dec on-chain `MATCHED` record below.
- **Verdicts recorded on-chain in `proofmark-verdicts`:**
  - `ATTESTED` first, once the GitHub attestation was found: tx `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89` (ledger 6356426).
  - `MATCHED` when the local rebuild callback arrived: tx `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc` (ledger 6356511). `verdicts.get(e866b142…e384f6, verifier)` stored level 2 with this transaction, with evidence URI `http://127.0.0.1:4000/v1/wasm/testnet/e866b142…e384f6` (local API URL).
  - `MATCHED` recorded again by the hosted API on 23 Dec 2026 after the GitHub rebuild run above: tx `5f3d65f0c35c3df1ca47cd9b45461789bbbf0e66f0fc5e85a0ddb817be95ea81`. Its evidence URI is `https://proofmark-api-oahe.onrender.com/v1/wasm/testnet/e866b142…e384f6`.

### Demonstrating `MISMATCH`

To exercise the failure path with the real pipeline (not a fake verdict), a deliberately mislabelled fixture was uploaded and deployed:

- Fixture contract: `CAQR7PTJL4346MHFLGIIEQEVRTNXV3TNXTPDHJCSL5T6TIGFORDG7KOX`, wasm `0deb336907d3b78aec47389a4f90af6b5dd15b196b703e678cfac0dd32a6efac`.
- Its `contractmetav0` declares a tampered source archive instead: `source_sha256` `3fc5821dff7e047b3c21f2b05b0eca660f84c98544e7d61fdbc5c6922e378fcf`, `source_uri` <https://github.com/Cage4D/Proofmark/releases/download/source-archive/source-tampered.tar.gz> (same vault, but `deposit` credits 1 extra unit). The fixture was made by rewriting `contractmetav0` in a copy of the honest Wasm (custom section only; code untouched), uploading that Wasm and deploying it with the demo token as constructor argument. The declared source builds something else than what is on-chain.
- `rebuild.yml` run [50690309169](https://github.com/Cage4D/Proofmark/actions/runs/50690309169) rebuilt the tampered archive to `3fd970274b43ccc94a3414e2f8b28f254a28ea63abbd21d4f4cf467667de7c51`, which differs from `0deb3369…efac` → `SEP58_REBUILD FAILED` (`hash_mismatch`). Result relayed to the signed callback; verdict **MISMATCH** ("Does not match its source"), on-chain record tx `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4` (ledger 6356626), on-chain level 3.
- The fixture is **not** part of the demo config or UI; it exists on testnet only to prove the verifier detects a source/code mismatch and records it.

## Repo layout

```text
apps/api NestJS API (Prisma/Postgres, Stellar RPC + Horizon)
apps/web Next.js web app
packages/shared Shared Zod schemas/types (dual CJS + types build)
packages/guard @proofmark/guard — before-you-sign check
openapi/ OpenAPI contract (source of truth)
contracts/ Soroban contracts: verdicts, orbit-vault, orbit-vault-copycat
examples/ a contract that refuses unverified code
scripts/ deploy, SEP-58 rebuild runner/worker, source-archive, registry-publish helpers
.github/workflows/ ci, rebuild (SEP-58 verifier), release-orbit-vault (SEP-55 + SEP-58 proof)
```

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
