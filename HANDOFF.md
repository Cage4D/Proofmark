# Proofmark — handoff

**Kept as a record of 2026-12-20, not as current documentation.** [README.md](README.md) is current and wins wherever the two differ. Since then: GitHub signatures are checked, the API is hosted, rebuild results arrive through its poller, and the Guard works on mainnet. Everything below was run and verified against Stellar **testnet** unless marked "not verified".

## What Proofmark does

Resolves a Soroban contract (Registry name, contract ID, or wasm hash), collects build proof (SEP-58 source rebuild, SEP-55 GitHub attestation, Stellar Expert signal), derives one verdict (`NONE | ATTESTED | MATCHED | MISMATCH`, plus `BUILT_IN` for SACs), and lets a signer check every contract a transaction touches before signing.

No invented verdicts: a contract with no positive proof resolves to `NONE`.

## Current state (summary)

- `orbit-vault` is **MATCHED** ("Verified: rebuilt and matched") in the live API and on the Contract page, with repo `Cage4D/Proofmark`, commit `5216fb47ab590c01f368447c728067e16be55ffc`, build image `docker.io/stellar/stellar-cli:30.1.0@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5`, original and rebuilt hash `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`, source archive fingerprint `84d0f996ce9cc53c78f4babb7c104d698beef0f87e4fafe8b3623d6f23a8b4e7`, and on-chain verdict tx `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc`.
- `ATTESTED` was recorded first for the same wasm in tx `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89` and superseded when the rebuild callback landed.
- `MISMATCH` was exercised with a deliberately mislabelled fixture contract (see below), on-chain record tx `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4`.
- `orbit-vault-copycat` remains `NONE`; the contract page for the vault was rendered in a headless browser and shows the full proof. The `/demo` Guard deposit flow was walked in the browser against the *previous* vault deployment (before it had proof); it was not repeated after the redeploy.

## Testnet deployments (live, funded by throwaway key)

| Thing | ID / hash |
|---|---|
| `proofmark-verdicts` contract | `CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC` (wasm `51421e0590dc7b0a3f75fa53e8c44b1bde3548391ef3f6d2c341fba7e00c553e`) |
| `orbit-vault` contract (current) | `CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` (wasm `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`) |
| `orbit-vault` contract (previous, kept on-chain, verdict `NONE`) | `CCVEPGCJBJMZU3M5G564PYKGD5IURF4G4PHEDVHZF6L6XJCHS6OR23D7` (wasm `4991e12fa1721a1399e124b06de51f0379bd79010c4d01d86d0f21f67ae3add9`) |
| `orbit-vault-copycat` contract | `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV` (wasm `2839a0550c66d6c39ba347835aa4d739cf2f2cb40a41a44d1849438425147b80`) |
| Demo USDC SAC | `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX` |
| Mismatch demo fixture (not in demo config) | contract `CAQR7PTJL4346MHFLGIIEQEVRTNXV3TNXTPDHJCSL5T6TIGFORDG7KOX`, wasm `0deb336907d3b78aec47389a4f90af6b5dd15b196b703e678cfac0dd32a6efac` |
| Verifier allowlist tx (`add_verifier`, same verifier key again — idempotent) | `2233fae3173aa5c9910d9184dca9925ba81a518db9644bb377fbedad0b61971f` (ledger 6356115) |
| Verdict record tx (orbit-vault, `ATTESTED`) | `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89` (ledger 6356426) |
| Verdict record tx (orbit-vault, `MATCHED`) | `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc` (ledger 6356511) |
| Verdict record tx (mismatch fixture, `MISMATCH`) | `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4` (ledger 6356626) |
| Previous vault verdict tx (`NONE`) | `e766919572dd96ce7c141d454c2786e935e1c1f91d78ab497328937926ceb320` |
| Demo-USDC SAC deploy tx | `033af1019854b44c11178ed72bd3304aa58828da1164174b20e5b10ee188a829` |
| Admin / deployer / verifier / demo-USDC issuer address | `GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA` (same keypair for all) |

**Throwaway key.** The source/admin/verifier/issuer secret is the same random testnet key in `.env.local` (gitignored) and `apps/api/.env` (gitignored). Regenerate both files before any real demo.

### Proof artefacts (SEP-58 / SEP-55)

- Source archive: <https://github.com/Cage4D/Proofmark/releases/download/source-archive/source.tar.gz>, sha256 `84d0f996ce9cc53c78f4babb7c104d698beef0f87e4fafe8b3623d6f23a8b4e7` (`git archive HEAD:contracts/orbit-vault` from `f33a4ce`; contract sources unchanged since). Published on the `source-archive` GitHub release.
- Build image (single-arch amd64 digest): `docker.io/stellar/stellar-cli:30.1.0@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5` (toolchain `1.100.1-x86_64-unknown-linux-gnu`). Note: the Docker Hub `latest`/`30.1.0` tag digest `8e947e8a…` is the multi-arch index; SEP-58 requires the single-arch digest above.
- Producer command (`release-orbit-vault.yml`, run 50688281055): `stellar contract build --locked --meta source_repo=github:Cage4D/Proofmark --meta bldimg=<image> --meta source_sha256=<archive sha> --meta source_uri=<uri> --meta bldopt=--locked` from the extracted archive mounted at `/source`. `stellar contract build` records exactly the `--meta` entries it is given (no auto-recording of flags), and injects `cliver` first; the compiler emits `rsver`/`rssdkver` in a separate `contractmetav0` section. The metadata parser reads **all** `contractmetav0` sections.
- Attestation (`actions/attest-build-provenance@v2`): subject `sha256:e866b142…e384f6`, `resolvedDependencies[0]` uri `git+https://github.com/Cage4D/Proofmark@refs/heads/main` with `digest.gitCommit=5216fb47ab590c01f368447c728067e16be55ffc`.
- Three independent rebuilds produced the same hash: release workflow (50688281055), local Docker worker `pnpm worker:rebuild --check cmxwf56dt0006mff1eapd908n`, GitHub rebuild workflow run 50690643191 (`rebuild-result` artifact PASSED).
- Mismatch fixture: wasm bytes are the honest vault's, but its `contractmetav0` was rewritten to declare the tampered archive (`source-tampered.tar.gz`, sha256 `3fc5821dff7e047b3c21f2b05b0eca660f84c98544e7d61fdbc5c6922e378fcf`, deposit credits +1). Rebuild of that archive yields `3fd970274b43ccc94a3414e2f8b28f254a28ea63abbd21d4f4cf467667de7c51` ≠ `0deb3369…efac` → `SEP58_REBUILD FAILED` (`hash_mismatch`) → `MISMATCH`. Result computed by `rebuild.yml` run 50690309169 (`rebuild-result` artifact) and relayed to the signed callback endpoint from the local machine.

## Files that are NOT in git (gitignored, you must recreate)

| File | Contents |
|---|---|
| `.env.local` (repo root) | `STELLAR_SOURCE_SECRET`, `STELLAR_ADMIN_ADDRESS`, `DEMO_ISSUER_ADDRESS`, plus `VERDICTS_CONTRACT_ID`, `DEMO_VAULT_ID`, `DEMO_COPYCAT_ID`, `DEMO_TOKEN_ID` written by `pnpm contracts:deploy` |
| `apps/api/.env` | copy of `apps/api/.env.example` + the four contract IDs + `VERIFIER_SECRET` + `DEMO_ISSUER_SECRET` + `PUBLIC_API_URL`, `REBUILD_REPO=Cage4D/Proofmark`, `GITHUB_TOKEN`, `REBUILD_CALLBACK_SECRET` (random 32 bytes). Local-only addition: `CORS_ORIGIN` also lists `http://127.0.0.1:3100` for the headless-browser check. |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000`, `NEXT_PUBLIC_VERDICT_CONTRACT_ID=CDF3JKV…JGVIC` |

## How to run

```sh
pnpm install
docker compose up -d # Postgres on 127.0.0.1:5432
pnpm --filter @proofmark/shared build
pnpm --filter @proofmark/api prisma:generate
pnpm --filter @proofmark/api prisma:push
pnpm --filter @proofmark/api seed # runs the real pipeline, ~1 min

# API (dist build)
pnpm --filter @proofmark/api build
(cd apps/api && NODE_OPTIONS=--no-network-family-autoselection node dist/src/main.js) # :4000

# Web
pnpm --filter @proofmark/web build
(cd apps/web && pnpm start) # :3000
```

`NODE_OPTIONS=--no-network-family-autoselection` is a local workaround for slow IPv6/dual-stack resolution to Stellar RPC; it is not needed in code or on other hosts.

If the API is restarted after editing `config.ts` or `.env`, **kill the process on :4000 first** (`ss -ltnp | grep :4000`) — an old instance holding the port causes silent `EADDRINUSE` crashes and you'll be talking to a stale build.

## How the SEP-58 rebuild runner works

- `apps/api/src/domain/sep58.ts` (unit-tested): validates SEP-58 fields (image allowlist + digest pin, `source_sha256`, `bldopt`/`bldarg` syntax, limits), reconstructs the invocation (`bldarg` default `contract build`, then `bldopt`, then `--meta key=value` for every recorded field in its original order), detects multi-arch manifests, picks the single release wasm.
- `scripts/rebuild.ts`: fetches wasm from RPC by hash, checks hash; parses metadata; asks Docker Hub's registry API for the exact manifest behind `bldimg` and rejects multi-arch lists / digest mismatches; downloads `source_uri` (or `--archive`) and checks `source_sha256`; checks the `.tar.gz` has one top-level dir, no links, no `..`; extracts; `chmod -R a+rwX` so the image's user can write `target/`; resolves `RUSTUP_TOOLCHAIN` from the image; runs `docker run --rm -v <src>:/source -w /source -e RUSTUP_TOOLCHAIN=… <image> <invocation>`; compares hashes; cleans up; posts signed callback (body JSON key order matters — the API HMACs the re-serialized parsed body).
- `scripts/rebuild-worker.ts`: `pnpm worker:rebuild -- --check <id>` reads the check from Postgres (`apps/api/.env` `DATABASE_URL`), marks it RUNNING, runs the same `runRebuild`, posts the callback to `PUBLIC_API_URL`. Needs local Docker with the pinned image (pull is ~380 MB; on a slow link it takes a while, layers are cached afterwards; cargo crates are fetched inside the container each run).
- `.github/workflows/rebuild.yml`: runs the same script on `workflow_dispatch { checkId, network, wasmHash }`, saves `result.json` artifact, posts callback when `vars.REBUILD_CALLBACK_URL` is set. Exit 1 on FAILED/ERROR (mismatch = red run) but the artifact is still uploaded; `runChecks`/`verify` stay QUEUED until a callback arrives.
- `.github/workflows/release-orbit-vault.yml`: downloads the published archive, verifies `SOURCE_SHA256`, builds in the pinned image with SEP-58 metadata, prints metadata, optionally checks `expectedWasmHash`, attests with `actions/attest-build-provenance@v2`, uploads the wasm artifact.

## Verified working

- Contract page in a headless browser (Proofmark web on `:3100` against the real API): shows **Verified: rebuilt and matched**, reason "We rebuilt this from github:Cage4D/Proofmark at 5216fb4 and got identical code.", Rebuilt from source / Matched, Built by GitHub / Signed record found, repo `Cage4D/Proofmark`, commit `5216fb4`, contract ID, code fingerprint `e866b142…84f6`, last checked, on-chain verdict tx `bbcc…01cc`, and under proof details: build image, code we rebuilt, code on Stellar, source archive URL, source archive fingerprint, signed by workflow URL.
- API: `GET /v1/contracts/testnet/<vault>` → verdict `MATCHED` with `onchainTxHash`; checks: `META_PARSE PASSED`, `SEP55_ATTESTATION PASSED`, `SEP58_REBUILD PASSED`, `STELLAR_EXPERT NOT_APPLICABLE`. `GET` on the mismatch fixture → `MISMATCH`, `SEP58_REBUILD FAILED` (hash mismatch), `onchainTxHash` set.
- On-chain (`proofmark-verdicts.get`): honest wasm local level 2, mismatch fixture level 3; all record txs + `add_verifier` + the earlier deposit tx are `successful` on Horizon.
- `POST /v1/contracts/testnet/<vault>/verify` → queued, dispatches `rebuild.yml`, records `ATTESTED` when the GitHub attestation exists; `POST` again returns `complete`/`MATCHED` and refreshes the cheap checks (metadata, SEP-55 + commit, Stellar Expert) without re-queuing a fresh rebuild.
- Tests: API vitest 32 tests (6 files, incl. new `sep58.test.ts` and multi-section metadata parse), contracts `cargo test` (verdicts 6, orbit-vault 2, copycat 1), workspace typecheck/build.
- GitHub Actions: `CI` green, `Release orbit-vault (full proof)` green (50688281055), `SEP-58 rebuild` green for the honest vault (50690643191) and red-with-`result.json` for the mismatch fixture (50690309169).

## Gotchas found the hard way

- `@colibri/build-verification` does not exist on npm (404). The rebuild runner is our own code; docs/specs were updated to say so.
- `stellar contract build` only records `--meta` entries it is passed; `bldopt=--locked` had to be passed explicitly for the metadata to declare the `--locked` flag. The replay passes every recorded field back through `--meta` in recorded order, which is what makes the wasm hash reproducible.
- A wasm can have two `contractmetav0` custom sections (compiler + CLI). The parser now reads all of them; reading only the first would hide `bldimg`/`source_sha256`.
- `docker manifest inspect <single-arch digest>` fails offline/client-side verification ("manifest verification failed"); the runner asks the Docker Hub registry API directly and checks the manifest SHA-256 against the digest and rejects image indexes.
- Container user in `stellar/stellar-cli` is `stellar` (uid 1000), GitHub runner is uid 1001: the extracted `/source` must be `chmod -R a+rwX`, and cleanup after the build must `chmod` before `rm -rf` (otherwise a successful rebuild ends as `EACCES` and the callback never fires).
- GitHub `workflow_dispatch` rejects an empty `contractId` input; the dispatch no longer sends it.
- `verifyContract` used to return before re-checking SEP-55 when a rebuild was fresh, leaving `gitCommit` null after the parser fix; it now refreshes cheap checks while keeping the fresh rebuild.
- SEP-55 provenance stores the commit in `resolvedDependencies[0].digest.gitCommit`; the URI is `git+https://github.com/Cage4D/Proofmark@refs/heads/main` (no SHA), so the API reads the digest field.
- Repo secrets/variables are not editable with our GitHub permissions (push-only), so the GitHub rebuild workflow cannot post callbacks in this repo as configured; the local worker posts directly, and the mismatch result was relayed from the artifact. Setting `REBUILD_CALLBACK_URL` + `REBUILD_CALLBACK_SECRET` on a repo you admin makes it fully automatic.
- Earlier: CORS allowlist, wallet-kit bundling, and demo-USDC SAC deployment fixes (see git history).

## Repo map

```
apps/api NestJS API (Prisma/Postgres + @stellar/stellar-sdk)
  src/stellar/stellar.service.ts RPC reads, recordVerdict, registryLookup
  src/verification/verification.service.ts checks, deriveLevel, refreshVerdict, dispatch, callback
  src/verification/github-attestation.service.ts SEP-55 payload and signature checks
  src/domain/meta.ts contractmetav0 parser; src/domain/sep58.ts SEP-58 validation/replay; src/domain/verdict.ts levels
  src/guard/guard.service.ts inspect tx XDR → per-contract verdicts
  src/demo/demo.service.ts demo config + USDC funding
  scripts/seed.ts runs the real pipeline against Postgres
apps/web Next.js app (React Query, @proofmark/guard)
packages/shared Zod schemas — build before api/web
packages/guard @proofmark/guard client package
contracts/verdicts proofmark-verdicts Soroban contract
contracts/orbit-vault honest demo vault
contracts/orbit-vault-copycat 1% skim vault
scripts/deploy-contracts.ts deploy all (allowlists verifier) or --only=vault
scripts/rebuild.ts SEP-58 runner; scripts/rebuild-worker.ts local worker
scripts/make-source-archive.sh git archive → source.tar.gz + sha256
.github/workflows/ ci.yml, rebuild.yml, release-orbit-vault.yml
```

## Next steps

1. Re-run the `/demo` browser walkthrough on the new vault (`CD7M…NJYN`) to see the Guard return `OK` for the real deposit and sign a fresh deposit tx; record it in README. (The earlier deposit tx `6293b1…` was on the previous vault.)
2. Set `REBUILD_CALLBACK_URL` and `REBUILD_CALLBACK_SECRET` as repo actions vars/secrets where you have admin so `rebuild.yml` posts callbacks directly; point `PUBLIC_API_URL` at a public deployment so on-chain evidence URIs resolve publicly.
3. Done: `sigstore` checks the SEP-55 bundle signature.
4. Optional: replace the shared throwaway key with separate admin and verifier keys (`add_verifier` the new verifier).
