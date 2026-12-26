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
VERDICTS_CONTRACT_ID=CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O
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

# If you change the code

Read [docs/architecture.md](docs/architecture.md) first. Then:

- **The API contract comes first.** Change `openapi/openapi.yaml`, run `pnpm generate:types`, update the Zod schemas in `packages/shared`, then the code. Don't write a second copy of a schema.
- **Controllers stay thin.** Logic goes in services, and rules that need no database or network go in `apps/api/src/domain` with tests.
- **Never invent data.** Verdicts, counts and transactions come from the real checks. A contract with no proof is "Not verified".
- **Don't edit `contracts/orbit-vault`.** The deployed vault is proven against that exact source.
- **The design is settled.** Use the tokens and components in [docs/design-system](docs/design-system/README.md).
- **Every screen has loading, empty, error and success states**, in plain words.
- **Testnet keys only.** Never commit or log a secret.
- Before you push: `pnpm lint && pnpm typecheck && pnpm -r --if-present test && pnpm build`.
