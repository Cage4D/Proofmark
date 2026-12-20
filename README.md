# Proofmark

Anyone about to use a Stellar app can see, **before signing**, whether the contract's code matches its published source.

Proofmark resolves a contract (Registry name, contract ID, or code fingerprint), collects build proof (SEP-58 source rebuild + SEP-55 GitHub attestation + Stellar Expert validation), turns it into one plain verdict, and checks every contract a transaction touches before you sign it.

## Who it's for

- People signing Soroban transactions who want to know what code they are about to trust.
- Wallet/app teams that want a before-you-sign check (`@proofmark/guard`) and a verification badge/API.

## What works now

- **Web app** (Next.js): home/search, contract detail, wasm detail, demo (throwaway account + real wallet toggle), Guard panel, docs/how pages.
- **API** (NestJS + Prisma/Postgres): lookup, contract/wasm detail, verify, guard inspect/submitted, activity, demo config/fund, rebuild callback, badge, admin reseed.
- **Shared contract**: `openapi/openapi.yaml` is the source of truth; shared Zod schemas in `packages/shared`.
- **Contracts** (Rust/Soroban, unit-tested):
  - `proofmark-verdicts` — admin allowlist, `record`, `get`, `require_level`, events, persistent TTL.
  - `orbit-vault` — demo vault the honest flow verifies.
  - `orbit-vault-copycat` — same surface, skims 1% of deposits to a fixed address (the dishonest case).

## Unfinished / mocked

- **Testnet contract IDs / tx hashes:** deployed and recorded under [Testnet IDs](#testnet-ids--tx-hashes). The deploy key is a throwaway testnet key; re-run `pnpm contracts:deploy` only if you want fresh IDs, then update `.env` + `.env.local`.
- **Prism mock (labelled mock):** `pnpm dev:mock` serves static example responses from `openapi/openapi.yaml` on `127.0.0.1:4010`. Use only for UI work; it is not real verification.
- **Real verification depends on config:** Stellar RPC/Horizon, demo issuer secret, GitHub token/rebuild runner, and verifier keys are required for the full live flow.
- **On-chain verdict writes:** wired into `refreshVerdict`, and skipped silently unless `VERDICTS_CONTRACT_ID` + `VERIFIER_SECRET` are set.

## How to run (local)

### Prerequisites

- Node.js 22.12+
- pnpm 10+
- Docker (for Postgres)

### Environment

```sh
cp apps/api/.env.example apps/api/.env
```

Key vars (no secrets committed): `DATABASE_URL`, `STELLAR_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, `HORIZON_URL`, `DEMO_ISSUER_SECRET`, `DEMO_VAULT_ID`, `DEMO_COPYCAT_ID`, `DEMO_TOKEN_ID`, `GITHUB_TOKEN`, `REBUILD_REPO`, `REBUILD_CALLBACK_SECRET`, `VERDICTS_CONTRACT_ID`, `VERIFIER_SECRET`.

### One start command (real API + web)

```sh
pnpm setup && pnpm dev
```

`pnpm setup` installs deps, starts Postgres, builds `@proofmark/shared`, generates the Prisma client, pushes the schema, and seeds local rows. `pnpm dev` starts the API (`:4000`) and web (`:3000`).

### Useful commands

```sh
pnpm dev:mock      # labelled mock: Prism static examples from openapi/openapi.yaml (:4010)
pnpm dev:api       # NestJS API (:4000)
pnpm dev:web       # Next.js web (:3000)
pnpm test          # workspace tests (API unit tests + contract tests)
pnpm typecheck     # workspace typecheck
pnpm build         # workspace builds
pnpm contracts:test    # cargo test across all three contracts
pnpm contracts:deploy  # build + upload wasm, deploy to testnet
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
| GET | `/v1/health` | Liveness + network |
| GET | `/v1/lookup?q=` | Resolve name / contract ID / wasm hash |
| GET | `/v1/contracts/:network/:id` | Contract detail + verdict |
| POST | `/v1/contracts/:network/:id/verify` | Re-run the verification pipeline |
| GET | `/v1/wasm/:network/:hash` | Wasm detail + checks |
| POST | `/v1/guard/inspect` | Check every contract a tx touches |
| POST | `/v1/guard/inspections/:id/submitted` | Record a signed tx outcome |
| GET | `/v1/activity` | Recent verdicts/activity feed |
| GET | `/v1/demo/config` | Demo addresses + balances |
| POST | `/v1/demo/fund` | Friendbot-fund the demo account |
| POST | `/v1/internal/rebuild-callback` | Rebuild runner callback (shared secret) |
| GET | `/v1/badge/:network/:id.svg` | Verification badge |
| POST | `/v1/admin/reseed` | Re-seed demo rows (`x-admin-token`) |

## Testnet IDs / tx hashes

- `proofmark-verdicts` contract: `CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC`
- `orbit-vault` contract: `CCVEPGCJBJMZU3M5G564PYKGD5IURF4G4PHEDVHZF6L6XJCHS6OR23D7`
- `orbit-vault-copycat` contract: `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV`
- Demo USDC SAC: `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX`
- Wasm hashes: verdicts `51421e05…c553e`, orbit-vault `4991e12f…e3add9`, copycat `2839a055…147b80`
- Verdict record tx (orbit-vault): `e766919572dd96ce7c141d454c2786e935e1c1f91d78ab497328937926ceb320`
- Verdict record tx (orbit-vault-copycat): `65a56dded20fa83d565302823f761e847cfdea0913aa494ca6869b10d5136365`
- Verifier allowlist tx: `118ec7f99faef3466a22bd2e2aa757ebfaa16d046accf7b14f8f7fb01e363485`
- Real deposit tx: `6293b106279a8cf2ace69664c4f1c40216d1396629ea06b2955fafbcc60a44cd` (successful, `orbit-vault`, 10 USDC, 2026-12-20T20:56:56Z, signed in the `/demo` page with a throwaway account; guard inspection `cmxwbttmj000xmf2qv5pxj5pw`)
- Copycat deposit attempt tx: none — the Guard returned `WARN` ("Orbit Vault (copycat, for the demo) isn't verified") and **Don't sign** was clicked, so nothing was signed or submitted. Guard inspection `cmxwbs519000mmf2qq8jy7vk2`.

**Honest verdict state of our demo vault:** the deployed `orbit-vault` wasm was built without SEP-46/SEP-58 metadata (`source_repo`, `bldimg`, `source_sha256`), so the pipeline correctly resolves it to `NONE` ("Not verified: no build proof"). That is why the real-vault deposit in the walkthrough was signed through **Sign anyway** (checkbox acknowledged), not **Continue to sign**, which needs the Guard decision to be `OK`. To reach `MATCHED`/`ATTESTED`, rebuild and redeploy the vault with SEP-58 metadata, run `.github/workflows/release-orbit-vault.yml` for the SEP-55 attestation, and run the rebuild workflow (or `@colibri/build-verification` locally).

## Repo layout

```text
apps/api           NestJS API (Prisma/Postgres, Stellar RPC + Horizon)
apps/web           Next.js web app
packages/shared    Shared Zod schemas/types (dual CJS + types build)
packages/guard     @proofmark/guard — before-you-sign check
openapi/           OpenAPI contract (source of truth)
contracts/         Soroban contracts: verdicts, orbit-vault, orbit-vault-copycat
scripts/           deploy + source-archive + registry-publish helpers
.github/workflows/ ci, rebuild, release-orbit-vault
```

## Notes

- Testnet only for signing flows. Mainnet is read-only lookup.
- Never commit secrets. Never log `VERIFIER_SECRET` or `DEMO_ISSUER_SECRET`.
- If code and API spec disagree, update `openapi/openapi.yaml` first.
- No invented verdicts: a contract with no positive proof resolves to `NONE`, not a guess.

## Authors

- [Cage4D](https://github.com/Cage4D)
- Agboola Olamidipupo
