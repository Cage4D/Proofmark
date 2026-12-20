# Proofmark backend spec

Read with `FRONTEND_SPEC.md`. `CLAUDE.md` holds the short version.

## 1. Overview

Proofmark tells a person about to sign a Stellar transaction whether each contract code it touches matches its published source. The backend resolves a contract (by Registry name, contract ID or code fingerprint) to its Wasm, collects build proof (a SEP-58 rebuild and a SEP-55 GitHub record), turns it into one plain verdict, writes that verdict to a Soroban contract on testnet, and answers "what am I about to sign?" for any unsigned transaction. A small TypeScript package, `@proofmark/guard`, gives wallets and apps the same check in one call.

### Rubric map

| Category | Weight | What earns it | Where |
|---|---|---|---|
| Working product | 30 | Every golden-path step works on testnet with real contracts; verdicts recorded on-chain; one-command local setup | `/v1/lookup`, `/v1/contracts/:id`, `/v1/guard/inspect`, `proofmark-verdicts` contract, `pnpm setup` |
| Innovation | 25 | Guard reads the simulated footprint and checks every contract code a transaction touches, not only the contract the user typed | `/v1/guard/inspect`, `packages/guard` |
| Market fit | 25 | Drop-in Guard package and REST API for wallets/apps, SVG badge for READMEs, Registry name lookup, plain verdict levels | `packages/guard`, `/v1/badge/...`, `RegistryService` |
| Code quality | 20 | Contract unit tests; parser and verifier tests on real fixtures; guard tests; CI; shared Zod schemas; our own contracts carry full proof and are verified by Proofmark itself | `contracts/*/src/test.rs`, `apps/api/test`, `.github/workflows/ci.yml` |

The strongest objection (other verifiers exist) is answered inside the product: each verdict lists which method or verifier produced it, and the Guard is the part none of them ship.

### Stack

- API: TypeScript, NestJS, PostgreSQL with Prisma, Zod (shared with the frontend). Node 22.12+.
- Stellar: `@stellar/stellar-sdk` 17.4.0 (RPC + XDR), Soroban Rust SDK 30.0.0, Stellar CLI 30.0.1, testnet RPC.
- Verification: our own strict SEP-58 rebuild runner (`scripts/rebuild.ts`) running the pinned `docker.io/stellar/stellar-cli` image, in GitHub Actions (`rebuild.yml`) or locally with Docker (`pnpm worker:rebuild`); `sigstore` (npm) to verify GitHub attestation signatures when available.
- **Override and why:** the hackathon requires something running on Stellar, so the repo adds Soroban contracts in Rust (`contracts/`). Rebuilds need Docker, so they run in GitHub Actions instead of on the API host.

### Repo layout

```
proofmark/
  apps/api/            NestJS API (+ scripts/seed.ts)
  apps/web/            Next.js app (see FRONTEND_SPEC.md)
  packages/shared/     Zod schemas + TS types (imported by api, web, guard)
  packages/guard/      @proofmark/guard: inspectTransaction() for wallets and apps
  contracts/verdicts/  proofmark-verdicts Soroban contract
  contracts/orbit-vault/          demo vault, published with full build proof
  contracts/orbit-vault-copycat/  demo copycat, deployed with no build proof
  scripts/             deploy-contracts.ts, publish-registry.sh, make-source-archive.sh
  .github/workflows/   ci.yml, release-orbit-vault.yml (SEP-55 + SEP-58), rebuild.yml (verifier runner)
  docker-compose.yml   postgres for local dev
```

## 2. Core flows

### Golden path (identical in FRONTEND_SPEC.md)

1. Open the Proofmark site. No wallet, no account. The home page shows a search box and a live list of recent checks.
   - Backend: `GET /v1/activity` returns the latest 20 checks and Guard inspections.
2. Click the example `orbit-vault` (a Registry name). The Contract page shows **Verified: rebuilt and matched**, with repo, commit, build image, both hashes and the on-chain verdict transaction.
   - Backend: `GET /v1/lookup?q=orbit-vault` resolves the name through the Registry contract, then returns the contract, its Wasm, the verdict and the checks.
3. Click **Try the before-you-sign check**. The demo app "Orbit Vault" opens with a throwaway testnet account already funded.
   - Backend: browser creates a keypair, funds it with Friendbot and adds the Demo USDC trustline itself; `POST /v1/demo/fund` sends 100 Demo USDC from the demo issuer.
4. Click **Deposit 10 USDC** on the copycat version of the vault. Before anything is signed, the Guard panel lists the contracts this transaction touches and flags one: **Not verified: no build proof**. The main button is **Don't sign**.
   - Backend: `POST /v1/guard/inspect` simulates the unsigned transaction, reads its footprint, resolves every contract code and returns `decision: "WARN"`.
5. Click **Deposit 10 USDC** on the real vault. The Guard shows every contract verified. Click **Continue to sign**; the deposit lands on testnet and the transaction hash links to the explorer.
   - Backend: `POST /v1/guard/inspect` returns `decision: "OK"`; the browser signs and submits through RPC; `POST /v1/guard/inspections/:id/submitted` stores the transaction hash for the activity feed.
6. Back on the Contract page, copy the badge snippet for a README.
   - Backend: `GET /v1/badge/testnet/:contractId.svg` serves the badge.

### Verification flow (any contract)

1. Resolve input: Registry name → contract ID (RegistryService); contract ID → Wasm hash (instance ledger entry); hash → Wasm bytes (ContractCode ledger entry). A Stellar Asset Contract has no Wasm: level `BUILT_IN`.
2. Parse `contractmetav0` (SEP-46) into `{key, value}[]`. Pick out `source_repo`, `home_domain` (SEP-55) and `bldimg`, `bldopt[]`, `bldarg[]`, `source_sha256`, `source_uri` (SEP-58).
3. Create `Check` rows: `META_PARSE` (always), `SEP55_ATTESTATION` (if `source_repo` exists, else `NOT_APPLICABLE`), `SEP58_REBUILD` (if `bldimg` and `source_sha256` exist, else `NOT_APPLICABLE`).
4. Run SEP-55 inline (under 5 s): see §7.
5. Queue SEP-58 rebuild: dispatch `rebuild.yml`; the workflow posts the result to `/v1/internal/rebuild-callback`.
6. Derive the verdict (§6), store it on `Wasm`, and write it on-chain with `record()` when it changed. Store the transaction hash.

## 3. Data model (Prisma)

```prisma
enum Network { TESTNET MAINNET }
enum Level { MATCHED ATTESTED BUILT_IN NONE MISMATCH }
enum CheckMethod { META_PARSE SEP55_ATTESTATION SEP58_REBUILD STELLAR_EXPERT }
enum CheckStatus { QUEUED RUNNING PASSED FAILED NOT_APPLICABLE ERROR }
enum GuardDecision { OK WARN BLOCK }

model Wasm {
  network        Network
  hash           String        // 64 hex chars, lowercase
  sizeBytes      Int?
  meta           Json          // [{ key, value }] from contractmetav0
  sourceRepo     String?       // "github:owner/repo"
  homeDomain     String?
  sep58          Json?         // { bldimg, bldopt[], bldarg[], source_sha256, source_uri }
  isBuiltIn      Boolean       @default(false)
  level          Level         @default(NONE)
  levelReason    String        // plain sentence shown in UI
  levelUpdatedAt DateTime      @default(now())
  onchainTxHash  String?
  contracts      Contract[]
  checks         Check[]
  createdAt      DateTime      @default(now())
  @@id([network, hash])
  @@index([level])
}

model Contract {
  network         Network
  id              String       // C... strkey
  wasmHash        String?
  wasm            Wasm?        @relation(fields: [network, wasmHash], references: [network, hash])
  registryName    String?
  registryVersion String?
  demoLabel       String?      // e.g. "Orbit Vault (copycat, for the demo)"
  lastResolvedAt  DateTime     @default(now())
  @@id([network, id])
  @@index([registryName])
}

model Check {
  id         String      @id @default(cuid())
  network    Network
  wasmHash   String
  wasm       Wasm        @relation(fields: [network, wasmHash], references: [network, hash])
  method     CheckMethod
  status     CheckStatus @default(QUEUED)
  summary    String      // plain sentence
  evidence   Json        // method-specific, see §7
  error      String?
  runUrl     String?     // GitHub Actions run URL for rebuilds
  startedAt  DateTime?
  finishedAt DateTime?
  createdAt  DateTime    @default(now())
  @@index([network, wasmHash, method, createdAt])
}

model GuardInspection {
  id          String        @id @default(cuid())
  network     Network
  xdrSha256   String
  contracts   Json          // GuardContract[] (shared schema)
  decision    GuardDecision
  source      String        // "demo" | "api" | "package"
  txHash      String?       // set after the browser submits
  createdAt   DateTime      @default(now())
  @@index([createdAt])
}
```

### Seed requirements

- Our demo contracts, real and checked: `orbit-vault` (full SEP-55 + SEP-58 proof, published to the Registry), `orbit-vault-copycat` (no metadata, no attestation), the Demo USDC Stellar Asset Contract, `proofmark-verdicts` itself (full proof).
- 15 to 30 real third-party testnet contracts run through the real pipeline by `pnpm seed`, so the activity feed and search look lived in. Candidates: Blend testnet `poolFactoryV2` (`CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6`), `backstopV2` (`CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA`), Blend test tokens, Reflector testnet feeds (`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`), the Registry contract, and a few contracts found through Registry names.
- Never write a verdict the pipeline did not produce. Most third-party contracts will be `NONE`; that is fine and true.
- Seed 6 to 10 Guard inspections by running the demo flow in a script (real simulations, real testnet deposits).

## 4. API

All routes under `/v1`. Success: `{ "data": ..., "meta"?: ... }`. Error: `{ "error": { "code": string, "message": string, "details"?: unknown } }`. Request and response shapes are Zod schemas in `packages/shared` (§8). `network` defaults to `testnet`.

### Lookup and contracts

| Pri | Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| P0 | GET | `/lookup` | none | query `q` (Registry name, `C…` ID or 64-hex hash), `network?` | `LookupResult`: `{ kind: "contract" \| "wasm" \| "many", contract?, wasm?, matches? }` | `NOT_FOUND` (404), `INVALID_QUERY` (400), `RPC_UNAVAILABLE` (503) |
| P0 | GET | `/contracts/:network/:id` | none | — | `ContractDetail`: contract + wasm + verdict + latest check per method + contracts sharing this code (max 10) | `NOT_FOUND`, `RPC_UNAVAILABLE` |
| P0 | POST | `/contracts/:network/:id/verify` | none, throttled 5/min/IP | `{}` | `{ checks: Check[] }` (queued/running) | `RATE_LIMITED` (429), `NOT_FOUND` |
| P1 | GET | `/wasm/:network/:hash` | none | — | `WasmDetail`: wasm + verdict + checks + contracts using it (paginated `?cursor`) | `NOT_FOUND` |
| P0 | GET | `/activity` | none | `limit?` (≤50, default 20), `cursor?` | `ActivityItem[]` (checks finished + guard inspections, newest first) | — |

### Guard

| Pri | Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| P0 | POST | `/guard/inspect` | none, throttled 30/min/IP | `{ network, xdr: string (base64 TransactionEnvelope, unsigned), source?: "demo" \| "api" \| "package" }` | `GuardResult`: `{ inspectionId, decision, contracts: GuardContract[], summary }` | `INVALID_XDR` (400), `SIMULATION_FAILED` (422, includes RPC error text), `RPC_UNAVAILABLE` (503) |
| P0 | POST | `/guard/inspections/:id/submitted` | none | `{ txHash }` | `{ ok: true }` | `NOT_FOUND` |

`GuardContract`: `{ contractId, codeHash \| null, name \| null, demoLabel \| null, level, label, reason, isBuiltIn }`.

### Badge, demo, internal, health

| Pri | Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| P1 | GET | `/badge/:network/:id.svg` | none | — | `image/svg+xml`, `Cache-Control: max-age=300` | unknown contract renders "Proofmark: unknown" |
| P0 | POST | `/demo/fund` | none, throttled 3/hour/IP and 1/address | `{ address }` (G… with Demo USDC trustline) | `{ txHash, amount: "100" }` | `NO_TRUSTLINE` (409), `RATE_LIMITED` |
| P0 | GET | `/demo/config` | none | — | `{ network, rpcUrl, vaultId, copycatId, tokenId, tokenCode, tokenIssuer, explorerBase }` | — |
| P0 | POST | `/internal/rebuild-callback` | HMAC header `x-proofmark-signature` (sha256 of body with `REBUILD_CALLBACK_SECRET`) | `RebuildResult` (§7) | `{ ok: true }` | `BAD_SIGNATURE` (401) |
| P1 | POST | `/admin/reseed` | header `x-admin-token` | — | `{ ok }` | 401 |
| P0 | GET | `/health` | none | — | `{ db: "ok", rpc: "ok" \| "down", latestLedger }` | — |

## 5. Auth and permissions

- No user accounts. Every public route is read-only or rate-limited.
- Demo signing happens in the browser with a throwaway testnet keypair; the server never holds user keys.
- Server keys (testnet only): `VERIFIER_SECRET` (allowlisted in `proofmark-verdicts`), `DEMO_ISSUER_SECRET` (Demo USDC issuer). Never log them. Never commit them.
- `/internal/*` needs the HMAC header; `/admin/*` needs `x-admin-token`.

## 6. Business logic and edge cases

### Verdict rules

| Level | When | Label (UI) | Reason sentence |
|---|---|---|---|
| `MATCHED` | SEP-58 rebuild `PASSED` | Verified: rebuilt and matched | "We rebuilt this from {repo} at {short commit} and got identical code." |
| `ATTESTED` | no passing rebuild, SEP-55 `PASSED` | Verified: built by GitHub | "GitHub signed a record that this exact code was built from {repo} at {short commit}." |
| `BUILT_IN` | Stellar Asset Contract | Built into Stellar | "This is Stellar's built-in token contract. It has no custom code." |
| `MISMATCH` | SEP-58 rebuild `FAILED` with a hash mismatch, or SEP-55 subject digest ≠ code hash | Does not match its source | "The published source builds different code from what is on-chain." |
| `NONE` | anything else | Not verified | "No build proof found for this code." |

`MISMATCH` beats every other level. A rebuild `ERROR` (infrastructure) never downgrades; it leaves the previous level and shows "We couldn't finish the rebuild. Try again."

### Guard decision

- `BLOCK` if any contract is `MISMATCH`.
- `WARN` if any contract is `NONE`.
- `OK` otherwise.
- Summary strings: OK "Every contract this transaction touches is verified." · WARN "{n} contract(s) in this transaction have no build proof." · BLOCK "A contract in this transaction does not match its published source."

### Footprint reading (Guard)

1. Decode the envelope; reject if not a single `InvokeHostFunction` operation (400 `INVALID_XDR`, message "Proofmark checks Soroban contract calls. This transaction has none.").
2. `rpc.simulateTransaction(tx)`. On simulation error return 422 with the RPC message.
3. From `transactionData.resources.footprint` (read-only + read-write): collect `contractCode` keys (code hashes) and `contractData` keys whose key is `ScVal::LedgerKeyContractInstance` (contract IDs).
4. `rpc.getLedgerEntries` for those instances to map contract ID → executable (Wasm hash or Stellar Asset).
5. For each code hash: use the stored verdict; if unknown, run META_PARSE + SEP-55 inline with a 4 s budget, queue the rebuild, and return the level known now.
6. Order contracts: the top-level invoked contract first, then by worst level.

### Validation, idempotency, limits

- `q`: trim; `C` + 55 base32 chars → contract ID; 64 hex → hash; otherwise Registry name (`[a-z0-9_/-]{1,64}`).
- `verify` is idempotent per (network, hash, method) while a check is `QUEUED` or `RUNNING`: return the existing rows.
- A rebuild older than 24 h may be re-run; otherwise `verify` returns the last result.
- RPC calls: 8 s timeout, 2 retries with backoff; on failure return 503 `RPC_UNAVAILABLE` ("Stellar testnet isn't answering right now. Try again in a minute.").
- GitHub API: use `GITHUB_TOKEN`; on 403 rate limit mark the SEP-55 check `ERROR` with "GitHub is rate-limiting us. We'll retry." and retry after reset.
- Rebuild timeout: 15 min. Late callbacks for a finished check are ignored.
- Image allowlist: only digest-pinned `docker.io/stellar/stellar-cli@sha256:…` (single-architecture manifest, checked against the registry). Others → `ERROR`, reason `multi_arch_image` / `invalid_image_ref`.

## 7. Integrations

### Stellar RPC

- `STELLAR_RPC_URL` (default `https://soroban-testnet.stellar.org`), network passphrase `Test SDF Network ; September 2015`.
- Contract instance → `ContractExecutable` (Wasm hash or Stellar Asset). Code → `getLedgerEntries(contractCode(hash))` returns Wasm bytes.

### Contract metadata (SEP-46)

- Read the Wasm custom section `contractmetav0`; decode a stream of `xdr.ScMetaEntry`. Unit-test against our own built Wasm and two third-party fixtures stored in `apps/api/test/fixtures/`.

### SEP-55 GitHub record

1. `source_repo` must be `github:<owner>/<repo>`; else `NOT_APPLICABLE`.
2. `GET https://api.github.com/repos/<owner>/<repo>/attestations/sha256:<hash>`.
3. Verify the Sigstore bundle signature with `sigstore` (npm): issuer `https://token.actions.githubusercontent.com`, certificate identity under `https://github.com/<owner>/<repo>/`. SEP-55 itself only checks the payload; we add the signature check and say so on the How we verify page.
4. Decode `dsseEnvelope.payload` (in-toto Statement v1). Check `subject[0].digest.sha256 == hash` and `predicate.buildDefinition.resolvedDependencies[0].uri` matches the repo; read `digest.gitCommit`.
5. Evidence: `{ repo, commit, workflowUrl, signerIdentity, attestationId }`.

### SEP-58 rebuild

- Runner: `.github/workflows/rebuild.yml` in the Proofmark repo, `workflow_dispatch` inputs `{ checkId, network, wasmHash }`. The API dispatches it with `POST /repos/{REBUILD_REPO}/actions/workflows/rebuild.yml/dispatches`.
- The job runs `scripts/rebuild.ts`: fetch the Wasm from RPC by hash, parse `contractmetav0` (SEP-58 fields), require a single-architecture digest-pinned `docker.io/stellar/stellar-cli` image, download `source_uri` and check `source_sha256`, extract the archive's single top-level directory, resolve the image's toolchain, replay `bldarg` + `bldopt` + every recorded `--meta` field in the image, and compare the rebuilt Wasm SHA-256 with the on-chain hash. It then POSTs `RebuildResult` `{ checkId, status: "PASSED" | "FAILED" | "ERROR", originalHash, rebuiltHash?, image, sourceSha256, sourceUri, runUrl, log? (last 200 lines) }` with the HMAC header.
- Local dev: `pnpm worker:rebuild --check <id>` runs the same runner against local Docker and calls the same callback. `pnpm rebuild:verify -- --wasm-hash <hex>` runs it standalone.

### Producing proof for our own contracts (`release-orbit-vault.yml`)

1. `git archive HEAD:contracts/orbit-vault` to `source.tar.gz` (top-level dir `orbit-vault/`); compute `source_sha256`; upload it as a release asset (`source_uri`).
2. Build inside the pinned image `docker.io/stellar/stellar-cli:30.1.0@sha256:<single-arch digest>` from the extracted archive mounted at `/source` with `stellar contract build --locked` and `--meta` entries for `source_repo`, `bldimg`, `source_sha256`, `source_uri` and `bldopt=--locked` (the CLI records only the entries it is given, so `bldopt` is passed explicitly).
3. `actions/attest-build-provenance` on the Wasm (permissions `id-token`, `contents`, `attestations`: write).
4. Deploy to testnet and publish to the Registry with `stellar-registry-cli`.
5. The workflow downloads the published archive and verifies its `source_sha256` (it does not re-archive), so the rebuilt hash is reproducible from the same bytes on any machine.

### Stellar Registry

- Resolve names with the Registry contract on testnet via simulation. **Day-1 spike:** confirm the testnet Registry contract ID and the exact lookup function names from the Registry repo or `stellar-registry-cli --help` (names may change; use what exists). Store them as `REGISTRY_CONTRACT_ID` and constants in `RegistryService`.
- Names without governance live under the `unverified/` prefix. That prefix is about the name, not the code. Show it as "Name not reviewed by Registry" and never confuse it with our "Not verified".
- Fallback if lookup fails: search by contract ID still works; the UI says "Registry lookup is unavailable right now."

### `proofmark-verdicts` contract (Rust, SDK 30.0.0)

```rust
#[contracttype] #[derive(Clone, Copy, PartialEq, Eq)]
#[repr(u32)] pub enum Level { None = 0, Attested = 1, Matched = 2, Mismatch = 3 }

#[contracttype] #[derive(Clone)]
pub struct Verdict { pub level: Level, pub evidence_sha256: BytesN<32>, pub evidence_uri: String, pub recorded_at: u64 }

#[contracterror] #[repr(u32)]
pub enum Error { NotVerifier = 1, NotAdmin = 2, NotVerified = 3 }

fn __constructor(env: Env, admin: Address);
fn add_verifier(env: Env, verifier: Address) -> Result<(), Error>;      // admin.require_auth()
fn remove_verifier(env: Env, verifier: Address) -> Result<(), Error>;
fn record(env: Env, verifier: Address, wasm_hash: BytesN<32>, level: Level,
          evidence_sha256: BytesN<32>, evidence_uri: String) -> Result<(), Error>; // verifier.require_auth(); allowlist; emits ("verdict", wasm_hash, verifier) -> level
fn get(env: Env, wasm_hash: BytesN<32>, verifier: Address) -> Option<Verdict>;
fn require_level(env: Env, wasm_hash: BytesN<32>, verifier: Address, min: Level) -> Result<(), Error>; // P1: lets other contracts refuse unverified code
```

- Storage: persistent, keyed `(wasm_hash, verifier)`; extend TTL on write and read.
- `evidence_uri` = `{PUBLIC_API_URL}/v1/wasm/{network}/{hash}`; `evidence_sha256` = sha256 of the canonical JSON evidence.
- Tests: allowlist enforced, admin-only changes, overwrite updates `recorded_at`, event emitted, `require_level` ordering (`Mismatch` never satisfies).

### Demo contracts

- `orbit-vault`: `deposit(from: Address, amount: i128)`, `withdraw(to: Address, amount: i128)`, `balance(of: Address) -> i128`, constructed with the Demo USDC token address. Full proof.
- `orbit-vault-copycat`: same interface and same app copy, but `deposit` sends 1% to a fixed address. Deployed with plain `stellar contract build`, no metadata, no attestation. Its README section says what it does and why it exists.
- Demo USDC: classic asset `USDC` issued by `DEMO_ISSUER`, used through its Stellar Asset Contract.

### Stellar Expert (P1, optional)

- If Stellar Expert exposes contract validation status in its public API, add a `STELLAR_EXPERT` check shown as "Listed as validated on Stellar Expert". **Spike first;** if no stable endpoint exists, cut it.

## 8. Shared types (`packages/shared`)

```ts
export const Network = z.enum(["testnet", "mainnet"]);
export const Level = z.enum(["MATCHED", "ATTESTED", "BUILT_IN", "NONE", "MISMATCH"]);
export const CheckMethod = z.enum(["META_PARSE", "SEP55_ATTESTATION", "SEP58_REBUILD", "STELLAR_EXPERT"]);
export const CheckStatus = z.enum(["QUEUED", "RUNNING", "PASSED", "FAILED", "NOT_APPLICABLE", "ERROR"]);
export const Decision = z.enum(["OK", "WARN", "BLOCK"]);

export const Verdict = z.object({ level: Level, label: z.string(), reason: z.string(),
  updatedAt: z.string().datetime(), onchainTxHash: z.string().nullable() });
export const Check = z.object({ id: z.string(), method: CheckMethod, status: CheckStatus,
  summary: z.string(), evidence: z.record(z.unknown()), runUrl: z.string().url().nullable(),
  startedAt: z.string().datetime().nullable(), finishedAt: z.string().datetime().nullable() });
export const WasmInfo = z.object({ network: Network, hash: z.string().regex(/^[0-9a-f]{64}$/),
  sizeBytes: z.number().nullable(), sourceRepo: z.string().nullable(), homeDomain: z.string().nullable(),
  sep58: z.object({ bldimg: z.string(), source_sha256: z.string(), source_uri: z.string().nullable() }).nullable(),
  isBuiltIn: z.boolean() });
export const ContractInfo = z.object({ network: Network, id: z.string(), registryName: z.string().nullable(),
  registryVersion: z.string().nullable(), demoLabel: z.string().nullable() });
export const ContractDetail = z.object({ contract: ContractInfo, wasm: WasmInfo.nullable(), verdict: Verdict,
  checks: z.array(Check), sharedWith: z.array(ContractInfo) });
export const LookupResult = z.object({ kind: z.enum(["contract", "wasm", "many"]),
  contract: ContractDetail.optional(), wasmHash: z.string().optional(), matches: z.array(ContractInfo).optional() });
export const GuardContract = z.object({ contractId: z.string(), codeHash: z.string().nullable(),
  name: z.string().nullable(), demoLabel: z.string().nullable(), level: Level, label: z.string(),
  reason: z.string(), isBuiltIn: z.boolean() });
export const GuardInspectRequest = z.object({ network: Network, xdr: z.string().min(1),
  source: z.enum(["demo", "api", "package"]).default("api") });
export const GuardResult = z.object({ inspectionId: z.string(), decision: Decision,
  contracts: z.array(GuardContract), summary: z.string() });
export const ActivityItem = z.discriminatedUnion("type", [
  z.object({ type: z.literal("check"), at: z.string().datetime(), contract: ContractInfo, level: Level, label: z.string() }),
  z.object({ type: z.literal("guard"), at: z.string().datetime(), decision: Decision, contractCount: z.number(), txHash: z.string().nullable() }),
]);
export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }) });
```

`packages/guard` exports `inspectTransaction(xdr: string, opts: { network, apiBase }) => Promise<GuardResult>` and `shouldBlock(result) => boolean`, with no React dependency.

## 9. Env, setup and deploy

| Var | Example | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql://cage:…@localhost:5432/proofmark` | |
| `STELLAR_NETWORK` | `testnet` | |
| `STELLAR_RPC_URL` | `https://soroban-testnet.stellar.org` | |
| `VERDICTS_CONTRACT_ID` | `C…` | from `scripts/deploy-contracts.ts` |
| `VERIFIER_SECRET` | `S…` | testnet only, allowlisted verifier |
| `DEMO_ISSUER_SECRET` | `S…` | testnet only |
| `DEMO_VAULT_ID` / `DEMO_COPYCAT_ID` / `DEMO_TOKEN_ID` | `C…` | |
| `REGISTRY_CONTRACT_ID` | `C…` | from the day-1 spike |
| `GITHUB_TOKEN` | | read attestations, dispatch rebuilds |
| `REBUILD_REPO` | `cage4d/proofmark` | |
| `REBUILD_CALLBACK_SECRET` | random 32 bytes | |
| `PUBLIC_API_URL` / `PUBLIC_WEB_URL` | | |
| `ADMIN_TOKEN` | random | |

Commands (root `package.json`, pnpm workspaces):

- `pnpm setup`: install, start Postgres with docker compose, `prisma migrate deploy`, build `shared`, then `pnpm seed`.
- `pnpm dev`: API on :4000 and web on :3000.
- `pnpm test`: Rust contract tests, API unit tests, guard tests.
- `pnpm contracts:deploy`: build and deploy contracts to testnet, write IDs to `.env.local`.
- `pnpm seed`: real checks on seed contracts plus scripted demo inspections.
- Deploy: web on Vercel; API on Railway or Render (Node 22) with managed Postgres; contracts on testnet. `README.md` lists the deployed contract IDs and three transaction hashes (verdict record, real deposit, copycat deposit attempt flagged).

## 10. Build order

### P0

- [x] Spike 1: orbit-vault built with SEP-58 metadata passes a strict SEP-58 rebuild locally.
- [ ] Spike 2: GitHub attestation for that Wasm fetched and signature-verified in Node.
- [ ] Spike 3: Registry testnet contract ID and lookup function names confirmed.
- [ ] Spike 4: `simulateTransaction` of a vault deposit lists the vault's code hash and the token instance in the footprint.
- [ ] pnpm monorepo scaffold, `packages/shared` with the schemas above, CI running lint, typecheck and tests.
- [ ] `contracts/verdicts` with tests; `contracts/orbit-vault` and `orbit-vault-copycat` with tests; `scripts/deploy-contracts.ts`.
- [ ] `release-orbit-vault.yml` producing full proof; publish `orbit-vault` to the Registry.
- [ ] Prisma schema and migrations; RPC service (instance → hash → Wasm); metadata parser with fixtures.
- [ ] SEP-55 checker with signature verification and tests.
- [ ] `rebuild.yml` and `/internal/rebuild-callback` with HMAC.
- [ ] Verdict derivation and on-chain `record()`.
- [ ] `/lookup`, `/contracts/:network/:id`, `/contracts/:network/:id/verify`, `/activity`, `/health`.
- [ ] `/guard/inspect` and `/guard/inspections/:id/submitted`; `packages/guard`.
- [ ] `/demo/config` and `/demo/fund`.
- [ ] Seed script; deploy API, DB and web; README with IDs and hashes.

### P1

- [ ] `/badge/:network/:id.svg`.
- [ ] `/wasm/:network/:hash`.
- [ ] `require_level` in the verdicts contract plus a test showing a contract refusing unverified code.
- [ ] Stellar Expert signal (only if the spike finds a stable endpoint).
- [ ] Read-only mainnet lookups (no on-chain writes).
- [ ] `/admin/reseed`.

## 11. Cut list

- Browser extension or wallet fork (the Guard package is the integration point).
- Mainnet verdict writes, user accounts, API keys, billing.
- Email or webhook alerts when a verdict changes.
- Scanning every contract on the network.
- A full source code viewer or diff.
- Non-GitHub source hosts.
- Running our own Registry governance; we use `unverified/` names unless a reviewed name is granted.
