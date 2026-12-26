# How Proofmark is built

For anyone changing the code. [README.md](../README.md) says what it does and how to run it, and [proof.md](proof.md) holds the evidence for what we claim.

## The parts

| Part | What it does |
|---|---|
| `apps/web` | Next.js site: search, contract pages, `/check`, `/demo` |
| `apps/api` | NestJS API: reads Stellar, runs the checks, stores and records verdicts |
| `packages/shared` | Zod schemas for every request and response. The API, site and Guard all use them |
| `packages/guard` | `@proofmark/guard`, the check that wallets and apps install. No dependencies |
| `contracts` | Soroban contracts: the verdict record and the two demo vaults |
| `examples/refuse-unverified` | A contract that asks the verdict record before it pays |
| `scripts` | Rebuild runner, deploy, and checks that read the chain without our API |
| `openapi/openapi.yaml` | The API contract. Change it first, then the code |

## What happens when you check a transaction

1. `GuardService` gets the unsigned transaction. `StellarService` simulates it and lists every contract the call reaches, and which assets move.
2. `ContractResolverService` finds the code each contract runs now, and reads the build details inside that code.
3. `CheckRunnerService` runs the checks that code hasn't had yet:
   - GitHub's signed build record, signature included (`GithubAttestationService`).
   - A rebuild from source. `RebuildDispatcherService` starts it in GitHub Actions, where `scripts/rebuild.ts` does the work. The result comes back through a signed callback, or `RebuildPollerService` picks it up.
4. `deriveVerdict` in `domain/verdict.ts` turns the finished checks into one verdict. It is a pure function with no database or network.
5. `VerdictStoreService` stores the verdict and writes it to the verdict contract on testnet when it changed.
6. `guardDecision` turns the verdicts into one decision: sign, think twice, or don't.

## Rules the code keeps

All but the last have tests.

- **A verdict belongs to code, not to an address.** Lookups always use the code fingerprint, so an upgraded contract starts again without proof.
- **Only a finished check changes a verdict.** Waiting, running and failed-to-finish checks are ignored, so an outage can't clear a warning.
- **A repo is named only when something from that repo backs it up.** A contract can write any repo into its own metadata. We need GitHub's signed record, or a source archive that only the repo's owners could publish (`domain/source-binding.ts`).
- **A mismatch beats everything else.**
- **What we record can be checked.** The chain holds a hash of the checks behind a verdict, and the API publishes the exact text that was hashed. `node scripts/check-evidence.mjs` compares them.
- **One transaction at a time for each account.** Verdict records and demo payments can share a testnet key, so they queue (`common/account-queue.ts`).
- **We never see a person's key.** Signing happens in the browser or wallet.

## Errors

Every error looks like `{ "error": { "code", "message" } }`, with a sentence a person can act on. Database and library messages go to the log, never to the reply. Rate-limited answers carry `Retry-After`.

## Limits on cost

Anyone can ask about any code, so each address has request limits, and all visitors together can start at most 20 rebuilds an hour. A rebuild less than a day old isn't repeated.
