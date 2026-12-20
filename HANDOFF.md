# Proofmark — handoff

State as of 2026-12-20. Everything below was run and verified locally against Stellar **testnet** unless marked "not verified".

## What Proofmark does

Resolves a Soroban contract (Registry name, contract ID, or wasm hash), collects build proof (SEP-58 source rebuild, SEP-55 GitHub attestation, Stellar Expert validation), derives one verdict (`NONE | ATTESTED | MATCHED | MISMATCH`, plus `BUILT_IN` for SACs), and lets a signer check every contract a transaction touches before signing.

No invented verdicts: a contract with no positive proof resolves to `NONE`.

## Testnet deployments (live, funded by throwaway key)

| Thing | ID / hash |
|---|---|
| `proofmark-verdicts` contract | `CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC` |
| `orbit-vault` contract | `CCVEPGCJBJMZU3M5G564PYKGD5IURF4G4PHEDVHZF6L6XJCHS6OR23D7` |
| `orbit-vault-copycat` contract | `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV` |
| Demo USDC SAC | `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX` |
| wasm hashes | verdicts `51421e0590dc7b0a3f75fa53e8c44b1bde3548391ef3f6d2c341fba7e00c553e`, vault `4991e12fa1721a1399e124b06de51f0379bd79010c4d01d86d0f21f67ae3add9`, copycat `2839a0550c66d6c39ba347835aa4d739cf2f2cb40a41a44d1849438425147b80` |
| Verifier allowlist tx (`add_verifier`) | `118ec7f99faef3466a22bd2e2aa757ebfaa16d046accf7b14f8f7fb01e363485` |
| Demo-USDC SAC deploy tx (`createStellarAssetContract`) | `033af1019854b44c11178ed72bd3304aa58828da1164174b20e5b10ee188a829` |
| Verdict record tx (orbit-vault) | `e766919572dd96ce7c141d454c2786e935e1c1f91d78ab497328937926ceb320` |
| Verdict record tx (orbit-vault-copycat) | `65a56dded20fa83d565302823f761e847cfdea0913aa494ca6869b10d5136365` |
| Admin / deployer / demo-USDC issuer address | `GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA` (same keypair for all three) |

**Throwaway key.** The source/verifier/issuer secret is the same random testnet key in `.env.local` (gitignored) and `apps/api/.env` (gitignored). Regenerate both files before any real demo, then re-run `pnpm contracts:deploy` (a fresh deploy needs a new `add_verifier` call — see "Deploy gotchas").

## Files that are NOT in git (gitignored, you must recreate)

| File | Contents |
|---|---|
| `.env.local` (repo root) | `STELLAR_SOURCE_SECRET`, `STELLAR_ADMIN_ADDRESS`, `DEMO_ISSUER_ADDRESS`, plus `VERDICTS_CONTRACT_ID`, `DEMO_VAULT_ID`, `DEMO_COPYCAT_ID`, `DEMO_TOKEN_ID` written by `pnpm contracts:deploy` |
| `apps/api/.env` | copy of `apps/api/.env.example` + the four contract IDs + `VERIFIER_SECRET` (= funded testnet secret) + `DEMO_ISSUER_SECRET` (= same secret) |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000`, `NEXT_PUBLIC_VERDICT_CONTRACT_ID=CDF3JKV…JGVIC` |

## How to run

```sh
pnpm install
docker compose up -d                      # Postgres on 127.0.0.1:5432
pnpm --filter @proofmark/shared build
pnpm --filter @proofmark/api prisma:generate
pnpm --filter @proofmark/api prisma:push
pnpm --filter @proofmark/api seed         # runs the real pipeline, ~1 min

# API (dist build — note: `pnpm dev:api` uses nest watch, both fine)
pnpm --filter @proofmark/api build && (cd apps/api && node dist/src/main.js)   # :4000

# Web
pnpm --filter @proofmark/web build && (cd apps/web && pnpm start)              # :3000
```

If the API is restarted after editing `config.ts` or `.env`, **kill the process on :4000 first** (`ss -ltnp | grep :4000`) — an old instance holding the port causes silent `EADDRINUSE` crashes and you'll be talking to a stale build. Same for :3000.

## Verified working (API-side)

- `GET /v1/health`, `/v1/activity?limit=`, `/v1/lookup?q=orbit-vault&network=testnet` (DB name match), `/v1/contracts/testnet/<id>`, `/v1/wasm/testnet/<hash>`, `/v1/demo/config`, `/v1/badge/testnet/<id>.svg` (200, `image/svg+xml`).
- `POST /v1/contracts/testnet/<vault>/verify` → `status: complete`, verdict `NONE`, **`onchainTxHash` persisted and identical across repeated reads**.
- `POST /v1/guard/inspect` with a real unsigned Soroban tx (XDR) touching `orbit-vault` → `decision: WARN`, contract listed with `level: NONE`, `blockedBy` populated.
- `POST /v1/demo/fund {"address":"G…"}` → funds 100 demo USDC from the issuer (requires the destination to have a `USDC:<issuer>` trustline first; the web demo page creates it).
- `pnpm typecheck` clean; API tests 22/22 (`apps/api`, vitest); contract tests 9/9 (`cargo test`: verdicts 6, orbit-vault 2, copycat 1); `pnpm --filter @proofmark/api build` and `pnpm --filter @proofmark/web build` succeed.

Wasm builds: `STELLAR_CLI_VERSION=30.0.0 cargo build --release --target wasm32v1-none --manifest-path contracts/<crate>/Cargo.toml`. soroban-sdk 30.x refuses to build without `STELLAR_CLI_VERSION` set (pure env check — no real stellar-cli needed). Crate dirs: `contracts/verdicts` (artifact `proofmark_verdicts.wasm`), `contracts/orbit-vault`, `contracts/orbit-vault-copycat`. The wasm target (`wasm32v1-none`) was installed via `RUSTUP_DIST_SERVER=https://mirrors.ustc.edu.cn/rust-static rustup target add wasm32v1-none` because the upstream download crawls at ~10 KB/s from this network; it is now installed.

## Verified with the frontend

All 8 routes return **200** on the built app (`next build && next start`): `/`, `/demo`, `/search`, `/how`, `/docs`, `/health-check`, `/c/testnet/<vault>`, `/w/testnet/<vault-hash>`.

Fixed so those pages work against the real API:

1. `apps/web/src/lib/api.ts` `demoFund` sent `{ address }`; the API requires `{ accountId }` → 400 on every demo setup. Fixed.
2. `DemoConfig` zod schema in `packages/shared` only declared `network` + `contracts`, so zod **stripped** `rpcUrl`, `horizonUrl`, `explorerBase`, `tokenCode`, `tokenIssuer` from `/v1/demo/config`. The demo page needs `tokenIssuer` for the trustline/balance steps; without it the whole throwaway-account flow silently degraded. Added the fields as optional.
3. `apps/web/src/app/demo/page.tsx` and `apps/web/src/app/c/[network]/[contractId]/ContractPageClient.tsx` defaulted the API base to `http://127.0.0.1:4010` (the Prism mock) when `NEXT_PUBLIC_API_BASE_URL` was unset. Now defaults to `:4000`.
4. `apps/web/next.config.ts` lacked `outputFileTracingRoot`, so with a stray `~/package-lock.json` Next inferred `$HOME` as workspace root and `next start` served 500s (`Cannot find module './932.js'`). Pinned to the repo root.
5. `apps/api/.env` had no `DEMO_ISSUER_SECRET`, so `/v1/demo/config` returned an empty `tokenIssuer` and `/v1/demo/fund` returned 503 "not configured". Set to the funded testnet key (which is also `DEMO_ISSUER_ADDRESS`).

## NOT verified / known gaps

- **No real browser session.** Client-side queries (React Query fetches), wallet connect, the throwaway-account setup, deposit signing and the guard panel were never clicked through in a browser; only SSR + the API calls behind them were checked.
- **Deposit transactions not sent.** Simulation now succeeds for a funded+trustlined account (see "Late fixes"), but no signed deposit tx has been submitted yet, so the two "deposit" rows in README (`Real deposit tx`, `Copycat deposit attempt tx`) remain pending.
- `pnpm dev:mock` (Prism) still serves the spec examples; anything set to `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4010` is mock data, not verification.
- On-chain verdicts are written only for `network === "testnet"` and non-`BUILT_IN`; mainnet lookups are read-only by design (`assertNetwork(..., write=false)`).
- Verdict rows are appended on every refresh (by design, it is a log). `currentVerdict` reads the newest row.
- `pnpm lint` (`next lint`) is not set up — it interactively asks to configure ESLint and exits 1. Nothing is broken; ESLint was never configured. Use `pnpm typecheck` instead.

## Bugs found and fixed this session (for context if something regresses)

- `scripts/deploy-contracts.ts`: looked for `contracts/proofmark-verdicts/…` (dir is `contracts/verdicts`, artifact `proofmark_verdicts.wasm`); called `Operation.createContract` (SDK 14 exposes `Operation.createCustomContract` and it needs an `address`). Both fixed — the script now deploys end to end and writes the IDs to `.env.local`.
- `StellarService.recordVerdict`: encoded `Level` as `scvVec([scvSymbol("None")])`; the contract declares `#[repr(u32)] enum Level { None = 0, … }`, which Soroban encodes as `scvU32`. That produced `HostError: Error(WasmVm, InvalidAction)`. Fixed to `scvU32`.
- `verifyContract` → `refreshVerdict`: `onchainTxHash` was reset to `null` on every refresh where the level was unchanged, so the newest row (the one shown) lost the tx hash. Now the previous hash is carried forward unless the level actually changed.
- `apps/api` TS config: TS 5.9 rejects `moduleResolution: bundler` with `module: commonjs` — fixed to `node`, with a path map to `packages/shared/dist/types/index.d.ts`. `packages/shared` builds both CJS (`dist/cjs`) and types (`dist/types`).
- Earlier: `Wasm` row had to be created before the `Contract` upsert (FK), and `CheckRun.contractId` had to become nullable for wasm-level checks.

## Late fixes (after handoff was first written)

- **CORS**: `CORS_ORIGIN` is now a comma-separated allowlist (`main.ts` splits it), and the default/env value is `http://localhost:3000,http://127.0.0.1:3000`. Before this the API only answered `Access-Control-Allow-Origin` for `localhost`, so the app served from `127.0.0.1:3000` had every fetch blocked by the browser.
- **Browser wallet import**: `apps/web/src/lib/wallet.ts` had `await import(/* webpackIgnore: true */ "@creit.tech/stellar-wallets-kit")`, which makes the browser see a bare specifier → "failed to resolve module specifier '@creit.tech/stellar-wallets-kit'". Removed the webpackIgnore comment; the package is a normal dependency and now bundles.
- **Guard `HostError: Error(Storage, MissingValue)` on deposit**: root cause was that `scripts/deploy-contracts.ts` only *derived* the demo-USDC SAC id with `asset.contractId(...)` and never deployed the asset contract. The vault constructor stores that address, so `balance()` worked but `deposit()` → `token::Client::transfer` hit a missing contract instance and the guard's `simulateFootprint` surfaced MissingValue. Deployed the SAC on testnet with `Operation.createStellarAssetContract` — tx `033af1019854b44c11178ed72bd3304aa58828da1164174b20e5b10ee188a829` — and patched `deployStellarAsset()` to deploy it on every run (idempotent: catches "already deployed"). Verified afterwards: a fresh throwaway with trustline + 100 USDC simulates `deposit` successfully (`prepareTransaction` OK), and `POST /v1/guard/inspect` on that deposit tx returns `WARN` listing both the vault (`NONE`) and the SAC (`BUILT_IN`).

## Repo map

```
apps/api                     NestJS API (Prisma/Postgres + @stellar/stellar-sdk)
  src/stellar/stellar.service.ts     RPC reads, recordVerdict, registryLookup
  src/verification/verification.service.ts   checks, deriveLevel, refreshVerdict
  src/guard/guard.service.ts         inspect tx XDR → per-contract verdicts
  src/demo/demo.service.ts           demo config + USDC funding
  src/admin/                         POST /v1/admin/reseed (x-admin-token)
  scripts/seed.ts                    runs the real pipeline against Postgres
apps/web                     Next.js app (React Query, @proofmark/guard)
packages/shared              Zod schemas — build before api/web
packages/guard               @proofmark/guard client package
openapi/openapi.yaml         API contract source of truth
contracts/verdicts           proofmark-verdicts Soroban contract
contracts/orbit-vault        honest demo vault
contracts/orbit-vault-copycat  1% skim vault
scripts/deploy-contracts.ts  builds were pre-built; uploads wasm + creates contracts
.github/workflows/           ci.yml, rebuild.yml, release-orbit-vault.yml (not exercised on GitHub)
```

## Next steps for whoever picks this up

1. Open `http://127.0.0.1:3000/demo` in a browser and walk the golden path: throwaway account → trustline + fund → deposit into `orbit-vault` → guard inspect → sign → confirm. That is the only unverified leg.
2. Record the two deposit tx hashes in `README.md` once they succeed.
3. Optional: wire `REBUILD_REPO` / `REBUILD_CALLBACK_SECRET` / `GITHUB_TOKEN` so the SEP-58 rebuild workflow actually runs instead of resolving `NOT_APPLICABLE`.
4. Optional: replace the throwaway testnet key with a dedicated verifier key, `add_verifier` it on the verdicts contract, and keep the admin key separate.
