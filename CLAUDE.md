# CLAUDE.md: Proofmark


Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.

- **User:** a person signing a Soroban transaction, and the wallet or app team that shows them the check.
- **Primary action:** check a contract or a transaction before signing.

## Hackathon context

- Stellar Hacks: Full Orbit (DoraHacks). Deadline **2026-12-29 20:00 UTC**; only work from 2026-12-14 counts.
- Judges clone, build and run the repo; anything they can't confirm counts as not done.
- Scoring: Working product 30, Innovation 25, Market fit 25, Code quality 20 (ties go to Working product).
- Must have:
  - public repo;
  - runs on Stellar testnet with contract IDs or tx hashes in the README;
  - a "How to run" section with one start command;
  - mocks labelled as mocks.

## Stack and structure

- **API:** NestJS + Prisma + PostgreSQL + Zod, Node 22.12+.
- **Web:** Next.js + React + TypeScript, GSAP (`@gsap/react`) + Lenis.
- **Stellar:** `@stellar/stellar-sdk` 14.6.1, Stellar CLI 30.1.0 (digest-pinned `docker.io/stellar/stellar-cli` image for rebuilds), Soroban SDK 30.1.0 (Protocol 30), testnet.
- **Override:** Rust Soroban contracts in `contracts/` because the event requires something on Stellar. Rebuilds (Docker) run in GitHub Actions (`rebuild.yml`), not on the API host.
- **Layout:**
  - `apps/api`
  - `apps/web`
  - `packages/shared` (Zod schemas, import from here only)
  - `packages/guard` (`@proofmark/guard`)
  - `contracts/{verdicts,orbit-vault,orbit-vault-copycat}`
  - `scripts/`
  - `.github/workflows/`

## Commands

- `pnpm setup`: install, Postgres via docker compose, migrate, seed
- `pnpm dev`: API :4000 + web :3000
- `pnpm test`: contracts, API, guard
- `pnpm contracts:deploy`: deploy to testnet, write IDs to `.env.local`
- `pnpm seed`: real checks on seed contracts + scripted demo inspections
- `pnpm build`
- Deploy: Vercel (web), Railway or Render (API + Postgres)

## Golden path (must always work)

1. Open the Proofmark site. No wallet, no account. The home page shows a search box and a live list of recent checks.
2. Click the example `orbit-vault` (a Registry name). The Contract page shows **Verified: rebuilt and matched**, with repo, commit, build image, both hashes and the on-chain verdict transaction.
3. Click **Try the before-you-sign check**. The demo app "Orbit Vault" opens with a throwaway testnet account already funded.
4. Click **Deposit 10 USDC** on the copycat version of the vault. Before anything is signed, the Guard panel lists the contracts this transaction touches and flags one: **Not verified: no build proof**. The main button is **Don't sign**.
5. Click **Deposit 10 USDC** on the real vault. The Guard shows every contract verified. Click **Continue to sign**; the deposit lands on testnet and the transaction hash links to the explorer.
6. Back on the Contract page, copy the badge snippet for a README.

## Product rules

- Every screen has loading, empty, error and success states.
- Real copy only (FRONTEND_SPEC §7); no lorem ipsum, no dead buttons.
- One primary action per screen; plain labels; familiar patterns.
- Never invent a verdict. Seed data comes from the real pipeline; most third-party contracts are honestly "Not verified".
- Testnet keys only; never commit secrets; never log `VERIFIER_SECRET` or `DEMO_ISSUER_SECRET`.
- Commits are authored as Cage4D. No Co-Authored-By, Claude-Session or other Claude attribution in code or commits.

## Design direction

`SITE.md` and the approved page decide how every page looks and flows. `docs/design-system/` supplies the parts once it exists. The frontend spec decides what pages do. Read the Corrections and Never sections before changing any page, and add new design corrections to `SITE.md`.

- Approved page: `docs/design/approved/home.html` (desktop + 390px), screenshots beside it.
- Motion: GSAP (`@gsap/react`) + Lenis; only the moments listed in SITE.md §8 go beyond quiet.

## Build order

**P0:**

- Day-1 spikes: SEP-58 strict verify, GitHub attestation and signature, Registry lookup names, simulate footprint.
- Monorepo, shared schemas, CI.
- Contracts and tests; deploy script; release workflow with full proof; publish `orbit-vault` to the Registry.
- RPC, metadata parser, SEP-55 checker, rebuild workflow and callback, verdict and on-chain `record()`.
- `/lookup`, `/contracts`, `/verify`, `/activity`, `/health`.
- `/guard/inspect` and `packages/guard`; `/demo/*`.
- Web: Home, Search, Contract page, `/demo` with the Guard, 404.
- Seed, deploy, README with IDs and hashes.

**P1:**

- Badge.
- `/wasm` + `/w` page.
- `/docs`, `/how`.
- `require_level`.
- Stellar Expert signal (only after the spike).
- Mainnet read-only lookups.
- Wallets Kit signing; reset account.

## Cut list (don't add)

- Browser extension.
- Accounts.
- Billing.
- Mainnet writes.
- Alerts.
- Network-wide scanning.
- Source viewer or diff.
- Non-GitHub hosts.
- Our own Registry governance.

## Specs

@SITE.md
@BACKEND_SPEC.md
@FRONTEND_SPEC.md

Read the relevant spec section before building each endpoint or screen. If code and spec disagree, ask before changing the golden path.
