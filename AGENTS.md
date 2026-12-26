# Proofmark: guide for agents and judges

Proofmark tells you, before you sign a Stellar transaction, whether each contract it touches runs the code its authors published. This file covers how to run it and how to check what we claim. [README.md](README.md) has the full detail.

## Fastest check: the live site

- Site: <https://proofmark-puce.vercel.app>
- Demo: <https://proofmark-puce.vercel.app/demo> (no wallet, no account, funded with testnet money for you)
- API: <https://proofmark-api-oahe.onrender.com/v1/health>. It sleeps when idle, so the first request can take about a minute.

What to do on the site:

1. Click the `orbit-vault` example. The page shows **Verified: rebuilt and matched**, with the repo, commit, build image, both hashes and the on-chain transaction.
2. Open the demo and deposit into the copycat vault. The Guard flags it as **Not verified** and suggests **Don't sign**.
3. Deposit into the real vault. The Guard passes it, and the deposit lands on Stellar testnet with a transaction link.
4. Open <https://proofmark-puce.vercel.app/check> and press "Blend on mainnet". It checks a real call to contracts that aren't ours.

## Check the on-chain claims (no install, no keys)

Needs Node 22.12 or newer. None of them calls our API.

```sh
node scripts/check-chain.mjs   # reads the contracts and verdicts from Stellar testnet; exits 0 when all pass
node scripts/sample-proof.mjs  # counts how many of 1,000 testnet contracts name their source
node scripts/sample-mainnet.mjs  # the same question for contracts in use on mainnet
```

## How to run

You need Node 22.12+, pnpm 10+ and Docker (running, for Postgres). Ports 3000, 4000 and 5432 must be free.

**1. Get the code and set the environment.** The IDs are public testnet contracts, not secrets.

```sh
git clone https://github.com/Cage4D/Proofmark.git && cd Proofmark
cp apps/api/.env.example apps/api/.env
cat >> apps/api/.env <<'EOF'
VERDICTS_CONTRACT_ID=CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC
DEMO_VAULT_ID=CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN
DEMO_COPYCAT_ID=CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV
DEMO_TOKEN_ID=CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX
EOF
```

**2. Start everything with one command.**

```sh
pnpm run setup && pnpm dev
```

Keep the word `run`: plain `pnpm setup` is a different command built into pnpm. Then open <http://localhost:3000>. The API is on <http://localhost:4000/v1/health>.

### Environment variables

Everything else in `apps/api/.env.example` already has a working default. These are empty, and the app starts without them:

| Variable | Without it |
|---|---|
| `DEMO_ISSUER_SECRET` | `/demo` can't send you Demo USDC, so use the live demo |
| `VERIFIER_SECRET` | Local verdicts aren't written on-chain |
| `GITHUB_TOKEN` | Local rebuilds can't be queued on GitHub |
| `REBUILD_CALLBACK_SECRET` | The API refuses rebuild callbacks |

### What a local run shows

- **`orbit-vault` shows "Verified: built by GitHub"**, and "Rebuilt from source" stays on "Rebuilding…". A local copy has no token to start the rebuild on GitHub. The live site shows the finished rebuild. To run the rebuild on your own machine with Docker: `pnpm rebuild:verify -- --wasm-hash e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`
- **`/demo` says it isn't set up on this server.** It needs a testnet key that we don't publish. Use the [live demo](https://proofmark-puce.vercel.app/demo).
- **Search, contract pages and recent checks** work fully against real Stellar data.

### Tests

```sh
pnpm lint
pnpm typecheck
pnpm -r --if-present test   # API, web and Guard
pnpm contracts:test         # Soroban contracts, needs Rust
```

### What is real and what is a mock

The site, API, seed data and demo all use real Stellar testnet data. The one mock is `pnpm dev:mock`, which serves example responses for UI work. Nothing above uses it. Current limits are under "Known issues" and "Unfinished / mocked" in the README.

---

# Working rules for contributors

These rules override default habits for this repo.

## 1) Frontend first, real API shape
- Build **frontend first**. Implement API contracts fully as we go (request/response shapes, errors, states), not mock-only UI.
- **`openapi/openapi.yaml` is the single source of truth** for the contract between frontend and backend. Both sides read it; if code and spec disagree, update the OpenAPI spec first, then align code.
- Until the real backend is in place, run a mock server that serves sample data from the OpenAPI spec (**Prism / `@stoplight/prism-cli`**, e.g. `prism mock openapi/openapi.yaml`). The frontend must make real HTTP calls to that server (no in-component fake data).

## 2) Design decisions: ask first, then build a design lab
- Do **not** make design decisions (colors, fonts, theme, visual flavour, component styling direction) without asking the user explicit questions first.
- Establish **design tokens** as the single source of truth before building real screens. No one-off hex/spacing/font values outside the token file.
- Build a **sample/design-lab page** where every component/state can be viewed and every change can be experimented with, so the design flavour is agreed on before it is applied to product screens.
- Use the relevant design skills (`frontend-design-tokens` and other UI skills) when working on design/components.

## 3) General
- Ask explicit questions before making any decision that is not already dictated by the specs (`CLAUDE.md`, `BACKEND_SPEC.md`, `FRONTEND_SPEC.md`, `openapi/openapi.yaml`).
- Follow `CLAUDE.md` (golden path, stack, product rules, cut list). Read the relevant spec section before building each endpoint or screen.
- `.phases/` is local-only planning material (gitignored); do not treat it as product code.

## 4) Backend (NestJS)
- Backend lives in `apps/api` (NestJS, TypeScript, Node 22.12+). Use pnpm workspace; shared types/schemas come from `packages/shared` (Zod) — no duplicate DTO schemas.
- **`openapi/openapi.yaml` is the source of truth** for the API contract (hand-maintained). Validate request/response data with shared Zod schemas; do not use class-validator/Swagger-generated spec as the contract source.
- Follow `BACKEND_SPEC.md` and `CLAUDE.md`. Read the relevant spec section before building each endpoint/module.
- Structure by domain module (`health`, `lookup`, `contracts`, `verification`, `guard`, `demo`, `activity`, `wasm/badge` as needed), with thin controllers and services holding logic.
- Use PostgreSQL + Prisma (`docker-compose.yml` for local dev). No fake in-handler data; use real DB/Stellar/RPC flows. Seed only for local/dev setup.
- Rebuild verification is async via GitHub Actions workflow + internal callback (per spec); no Redis/BullMQ for MVP.
- Errors use the spec error shape (`{ error: { code, message, details? } }`) and correct HTTP status codes.
- Add tests for verification/parsing/guard logic and critical endpoint behavior; keep code small and explicit.
