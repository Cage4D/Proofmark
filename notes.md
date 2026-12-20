# Proofmark notes / task checklist

Checked against: `CLAUDE.md`, `BACKEND_SPEC.md`, `FRONTEND_SPEC.md`, `HACKATHON.md`, `AGENTS.md`, `openapi/openapi.yaml` (2026-12-20).

Legend: `[x]` confirmed in code/docs in this repo now, `[ ]` not done / needs real deploy or live testnet proof.

## Repo / working rules (AGENTS.md, CLAUDE.md)
- [x] `openapi/openapi.yaml` is the API contract source of truth (hand-maintained).
- [x] Frontend makes real HTTP calls (no in-component fake data); Prism mock supported.
- [x] Shared Zod schemas/types in `packages/shared` (used by web/guard/api).
- [x] Design tokens + design-lab page (`/design-lab`) before product screens.
- [x] No secrets committed; env files ignored. No Claude attribution in commits.
- [x] Backend ground rules documented in `AGENTS.md` (NestJS, Zod validation, Prisma/Postgres, domain modules, spec error shape).

## Golden path (CLAUDE.md / specs)
- [x] Home: search box + recent checks UI (`/`, `/search`) wired to real API calls.
- [x] Contract page shows verdict/facts/proof/checks/on-chain tx hash fields (`/c/[network]/[id]`).
- [x] Demo “Orbit Vault” with throwaway testnet account setup (Friendbot + trustline + demo fund).
- [x] Guard panel before sign: lists touched contracts, decision (OK/WARN/BLOCK), safe default.
- [x] Demo deposit flow: build tx, inspect, sign/submit, tx hash link, submitted callback.
- [ ] Golden path confirmed end-to-end on real testnet API + deployed contracts (private-window cold run). Needs funded testnet deploy + a browser session.

## Frontend P0 (FRONTEND_SPEC.md)
- [x] Next.js app scaffold, shared types, TanStack Query, GSAP + Lenis setup.
- [x] Layout/nav/footer, 404.
- [x] `SearchBox`, `/search`, Home with `ActivityList`.
- [x] Contract page with verdict banner/facts/proof rows, polling, Check again.
- [x] `/demo`: account setup, vault cards, deposit tx building.
- [x] `GuardPanel` wired to `@proofmark/guard`; sign + submit; submitted callback.
- [x] States/copy pass (loading/empty/error/success) on main screens.
- [ ] Mobile + cold-run browser QA pass recorded.

## Frontend P1
- [x] Badge block on contract page.
- [x] `/docs`, `/how`, `/w/[network]/[hash]`.
- [x] Reset account on `/demo`.
- [x] Optional real-wallet signing via Stellar Wallets Kit (toggle).
- [ ] Mainnet read-only lookups UI toggle (cut/optional).

## Backend P0 (BACKEND_SPEC.md / openapi)
- [x] NestJS app scaffold (`apps/api`), config/env validation, Prisma schema, docker-compose Postgres.
- [x] `GET /v1/health`.
- [x] `GET /v1/lookup` (contract id / wasm hash / name lookup from DB; real Stellar resolve for contract id).
- [x] `GET /v1/contracts/:network/:id` (real resolve + stored checks/verdict).
- [x] `POST /v1/contracts/:network/:id/verify` (queues/runs checks; idempotent when queued/running/fresh).
- [x] `GET /v1/activity`.
- [x] `POST /v1/guard/inspect` (simulates XDR footprint, resolves contracts, stores inspection).
- [x] `POST /v1/guard/inspections/:id/submitted`.
- [x] `GET /v1/demo/config` + `POST /v1/demo/fund` (real Horizon payment when issuer secret configured).
- [x] `POST /v1/internal/rebuild-callback` (HMAC/admin gated).
- [x] Verification core: SEP-46 metadata parse, SEP-55 attestation check (GitHub API + payload checks; sigstore when available), SEP-58 rebuild dispatch/callback handling, verdict derivation.
- [x] `packages/guard` inspectTransaction/shouldBlock.
- [ ] Real Stellar testnet contract IDs configured (`VERDICTS_CONTRACT_ID`, demo IDs, registry ID). Needs funded source key; `pnpm contracts:deploy` writes them to `.env.local`.
- [ ] Real SEP-58 rebuild workflow proven on demo contract (day-1 spike) and CI workflow wired for this repo’s secrets.
- [x] On-chain verdict `record()` implemented (`StellarService.recordVerdict`, wired into `refreshVerdict`); needs deployed contract + funded `VERIFIER_SECRET`.
- [x] Seed script runs the real pipeline against testnet (3 third-party contracts resolved; honest `NONE` + Stellar Expert signal). Demo contracts run once IDs are configured.

## Backend P1 / spec extras
- [x] `GET /v1/wasm/:network/:hash`.
- [x] `GET /v1/badge/:network/:id.svg`.
- [x] `require_level` in verdicts contract + tests (`require_level_ordering`, `Mismatch` never satisfies).
- [x] Stellar Expert signal: spike found `validation.status` on the public API; `STELLAR_EXPERT` check shipped.
- [x] Mainnet read-only lookups (`StellarService` allows mainnet reads via mainnet RPC; writes stay testnet-only).
- [x] Admin reseed endpoint (`POST /v1/admin/reseed`, `x-admin-token`).

## Contracts (BACKEND_SPEC.md)
- [x] `proofmark-verdicts` Soroban contract implemented + 6 tests. Deploy pending funded testnet key.
- [x] `orbit-vault` implemented + tests. Full SEP-55/58 proof + publish pending deploy.
- [x] `orbit-vault-copycat` implemented + tests (1% of deposits to a fixed address). Deploy pending.
- [x] `scripts/deploy-contracts.ts`, `scripts/publish-registry.sh`, `scripts/make-source-archive.sh`.
- [x] `.github/workflows/ci.yml`, `release-orbit-vault.yml` and `rebuild.yml`.

## Quality / tests / ops
- [x] API unit tests for verdict/meta/hash/guard logic (vitest).
- [x] API tests run: 22 pass (`pnpm test` also runs cargo tests).
- [x] Contract Rust tests run: verdicts 6, orbit-vault 2, copycat 1 — all pass.
- [ ] CI workflow present (`.github/workflows/ci.yml`); green run needs push.
- [x] `pnpm setup` path validated locally (install, Postgres, shared build, Prisma push, real seed).
- [ ] Deployed web/API + README with testnet contract IDs and 3 tx hashes.

## Hackathon submission (HACKATHON.md)
- [ ] Public repo README: what it does, who for, how to run, unfinished/mocked.
- [ ] Testnet contract IDs or tx hashes in README.
- [ ] “How to run” with env vars (no secrets) and one start command.
- [ ] Mocks labelled as mocks (Prism mock).
- [ ] Live link (optional) / judges can clone-build-run.
