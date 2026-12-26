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

You need Node 22.12+ and pnpm 10+. Ports 3000 and 4000 must be free. No keys, accounts or settings to fill in.

**1. Get the code.**

```sh
git clone https://github.com/Cage4D/Proofmark.git && cd Proofmark
```

**2. Start everything with one command.**

```sh
pnpm run setup && pnpm dev
```

Keep the word `run`: plain `pnpm setup` is a different command built into pnpm. Then open <http://localhost:3000>. The API is on <http://localhost:4000/v1/health>.

Have Docker running if you can. It is used for Postgres and for rebuilding contracts from source. Without it, setup uses a built-in Postgres (PGlite) and everything except the rebuild works.

### What setup does

1. Installs the packages and creates `apps/api/.env` from the example.
2. Creates your own demo on Stellar testnet. It makes a throwaway key, funds it from the public faucet, and creates new instances of `orbit-vault`, `orbit-vault-copycat` and `proofmark-verdicts` **from the code that is already on testnet**. The IDs differ from the ones in the README, but the code hashes are the same, so the proof is too. The key stays in `apps/api/.env`, which git ignores.
3. Runs the real checks on those contracts and a few third-party ones.

### What a local run shows

- **The whole demo works**: a funded test account, the copycat flagged before signing, and a real deposit on testnet through your own copy of the vault.
- **With Docker, `orbit-vault` is rebuilt on your machine.** It starts as "Verified: built by GitHub" and becomes **"Verified: rebuilt and matched"** when your rebuild gives the same code, usually within a few minutes. The first rebuild downloads the pinned Stellar CLI image.
- **Without Docker, it stays "Verified: built by GitHub"** and the rebuild row says that it couldn't run. The live site shows a finished rebuild.
- **Verdicts are written on-chain**, to your own copy of the verdict contract.
- If the testnet faucet doesn't answer during setup, everything but the demo deposit still works. Try again with `pnpm demo:setup`.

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
