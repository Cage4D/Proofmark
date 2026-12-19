# Proofmark frontend spec

Read with `BACKEND_SPEC.md`. This spec decides what each screen does. If a `SITE.md` or a design system exists (for example `docs/design-system/`), it decides how pages look and flow.

## 1. Overview

Proofmark lets anyone about to use a Stellar app see, before signing, whether the contract's code matches its published source. The target user is a person signing a Soroban transaction, plus the wallet or app team that wants to show that check. The single primary action is **checking a contract or a transaction before signing**.

### Rubric map

| Category | Weight | What earns it on screen |
|---|---|---|
| Working product | 30 | Search → Contract page → /demo → Guard → real testnet deposit, with no wallet or account; every screen has loading, empty, error and success states |
| Innovation | 25 | The Guard panel: every contract a transaction touches, each with its proof level, before the signature |
| Market fit | 25 | Plain verdict labels, copyable badge, "Add the check to your app" page with the `@proofmark/guard` snippet, Registry names in search |
| Code quality | 20 | Typed data from `packages/shared`, no console errors, tests for the Guard panel and verdict labels |

## 2. UX principles for this product

1. **Ease of use:** a first-time visitor reaches a verdict in under 20 seconds (one click on an example) and sees the Guard catch the copycat in under a minute. No wallet, no sign-up.
2. **Ease of understanding:** every verdict is one label plus one sentence. Technical proof (hashes, images, SEP numbers) sits under "Show proof details", collapsed.
3. **Intuitiveness:** search box like a package registry or explorer; the Guard looks like a familiar confirmation dialog with a safe default button.
4. **Real-product feel:** recent real checks on the home page, real testnet transactions, explorer links, badges that render anywhere.
5. **Golden path first:** the demo account is created and funded automatically; demo data is labelled "Testnet demo".

## 3. Information architecture

```
/                         Home: search, examples, recent checks, how it works (short)
/search?q=                Lookup results (redirects when there's exactly one match)
/c/[network]/[contractId] Contract page: verdict, facts, proof, on-chain record, badge
/demo                     Orbit Vault demo app with the Guard
/docs                     Add the check to your app (P1)
/how                      How we verify (P1)
/w/[network]/[hash]       Code fingerprint page (P1)
404                       Not found
```

Top nav: logo (home), Search (focuses the search box), **Try the demo**, Docs (P1), How we verify (P1). Footer: GitHub repo, verdict contract ID with explorer link, "Testnet".

## 4. User flows

### Golden path (identical in BACKEND_SPEC.md)

| # | Step | Screen | Single action |
|---|---|---|---|
| 1 | Open the Proofmark site. No wallet, no account. The home page shows a search box and a live list of recent checks. | `/` | Read |
| 2 | Click the example `orbit-vault` (a Registry name). The Contract page shows **Verified: rebuilt and matched**, with repo, commit, build image, both hashes and the on-chain verdict transaction. | `/` → `/c/testnet/{vaultId}` | Click example chip |
| 3 | Click **Try the before-you-sign check**. The demo app "Orbit Vault" opens with a throwaway testnet account already funded. | `/demo` | Click CTA |
| 4 | Click **Deposit 10 USDC** on the copycat version of the vault. Before anything is signed, the Guard panel lists the contracts this transaction touches and flags one: **Not verified: no build proof**. The main button is **Don't sign**. | `/demo` + Guard panel | Click Deposit (copycat) |
| 5 | Click **Deposit 10 USDC** on the real vault. The Guard shows every contract verified. Click **Continue to sign**; the deposit lands on testnet and the transaction hash links to the explorer. | `/demo` + Guard panel | Click Continue to sign |
| 6 | Back on the Contract page, copy the badge snippet for a README. | `/c/testnet/{vaultId}` | Click Copy |

### Secondary flows

- **Look up any contract:** paste a contract ID → Contract page → if unknown, checks start automatically and the page updates live.
- **Check again:** Contract page → **Check again** → checks rerun.
- **Integrate (P1):** `/docs` → copy the `@proofmark/guard` snippet or the badge markdown.

## 5. Screens

### 5.1 Home `/` (P0)

- **Purpose:** explain Proofmark in one screen and get the visitor to a verdict.
- **Primary action:** search (or click an example).
- **Regions, in order:**
  1. Headline and pitch line.
  2. Search box with example chips: `orbit-vault`, "Orbit Vault (copycat)", one Blend testnet contract.
  3. **Try the before-you-sign check** CTA.
  4. Recent checks (`GET /v1/activity?limit=10`), each linking to its Contract page; rows show time ago, name or short ID, verdict pill; Guard rows show the decision and a tx link.
  5. How it works: three short steps.
  6. Footer.
- **Data:** `GET /v1/activity`, `GET /v1/demo/config` (example IDs).
- **States:**
  - loading: skeleton rows (5);
  - empty: "No checks yet. Try one of the examples above.";
  - error: "Recent checks didn't load." + **Retry**;
  - success: list.

### 5.2 Search results `/search?q=` (P0)

- **Purpose:** resolve what the visitor typed.
- **Primary action:** choose a match.
- **Behaviour:**
  - On submit, call `GET /v1/lookup?q=`.
  - `kind: "contract"` → redirect to the Contract page.
  - `kind: "wasm"` → redirect to `/w/...` (P1) or show the contracts using it.
  - `kind: "many"` → list of matches.
- **States:**
  - loading: "Looking up {q}…";
  - not found: "We couldn't find {q} on testnet. Check the name or paste a contract ID (starts with C).";
  - invalid: "That doesn't look like a Registry name, contract ID or code fingerprint.";
  - RPC down: "Stellar testnet isn't answering right now. Try again in a minute." + **Retry**.

### 5.3 Contract page `/c/[network]/[contractId]` (P0)

- **Purpose:** one clear verdict for one contract, with the proof behind it.
- **Primary action:** for verified contracts, **Try the before-you-sign check**; otherwise **Check again**.
- **Regions, in order:**
  1. Verdict banner: label + reason sentence (from API).
  2. Facts list: name (Registry name and version, with the note "Name not reviewed by Registry" for `unverified/` names), contract ID (copy), code fingerprint (copy, shortened), source repo + commit (links), last checked.
  3. Proof section, one row per method:
     - "Rebuilt from source" (SEP58_REBUILD), "Built by GitHub" (SEP55_ATTESTATION);
     - status pill and summary per row;
     - "Show proof details" expands images, both hashes, signer identity, run link.
  4. On-chain record: "Recorded on Stellar testnet" + tx link + verdict contract ID.
  5. Badge (P1): preview + markdown snippet + **Copy**.
  6. Other contracts using this code (`sharedWith`).
- **Data:** `GET /v1/contracts/:network/:id`; poll every 5 s while any check is `QUEUED` or `RUNNING`; **Check again** → `POST /v1/contracts/:network/:id/verify`.
- **States:**
  - loading: skeleton banner and facts;
  - checking (new contract): banner "Checking this contract…" with per-row progress; rebuild row says "Rebuilding from source. This usually takes 3 to 6 minutes. You can leave this page.";
  - not found: as 5.2;
  - error: banner "We couldn't load this contract." + **Retry**;
  - rate limited on Check again: toast "You've checked this a lot. Try again in a minute.";
  - success: as above.
  - Built-in token contracts show "Built into Stellar" and hide the Proof section.

### 5.4 Demo app `/demo` (P0)

- **Purpose:** show the Guard catching a copycat before a signature.
- **Primary action:** **Deposit 10 USDC**.
- **Regions, in order:**
  1. Demo banner: "Orbit Vault is a demo app on Stellar testnet. Proofmark checks every transaction before you sign it."
  2. Account card:
     - throwaway address (short, copy);
     - Demo USDC balance, XLM balance;
     - **Reset account** (P1).
  3. Two vault cards side by side (stacked on mobile):
     - "Orbit Vault": your balance in the vault, **Deposit 10 USDC**;
     - "Orbit Vault (copycat, for the demo)": same, plus a small note "Same app, different contract code."
  4. "What just happened" log: last 5 actions with tx links.
- **Account setup on load (P0, automatic):**
  1. Generate a keypair; keep it in memory and `sessionStorage` (wrapped in try/catch; if storage fails, keep it in memory).
  2. Friendbot.
  3. Add the Demo USDC trustline, signed in the browser.
  4. `POST /v1/demo/fund`.

  Progress text per step:
  - "Creating a testnet account…"
  - "Getting test XLM…"
  - "Adding Demo USDC…"
  - "Sending you 100 Demo USDC…"
- **Deposit:**
  1. Build the unsigned `deposit` transaction with the JS SDK.
  2. `POST /v1/guard/inspect` (source `"demo"`).
  3. Open the Guard panel.
- **Data:** `GET /v1/demo/config`, `POST /v1/demo/fund`, `POST /v1/guard/inspect`, `POST /v1/guard/inspections/:id/submitted`, RPC for balances and submission.
- **States:**
  - setting up: step list with spinner;
  - setup failed: "We couldn't set up your test account ({step})." + **Try again**;
  - funding rate limited: "Test funds are limited per hour. Your account already has enough for the demo." when balance ≥ 10;
  - ready: as above;
  - submitting: button shows "Sending…";
  - success: toast "Deposited 10 USDC" with tx link;
  - submit failed: inline error with the RPC message in plain words.

### 5.5 Guard panel (component, P0)

- **Purpose:** the before-you-sign check.
- **Opens:** as a modal dialog with focus trapped.
- **Regions:**
  1. Title "Before you sign".
  2. Decision sentence (`summary`).
  3. List of contracts touched: name or demo label, short ID, label pill, reason; built-in contracts grouped last.
  4. Buttons, by decision:
     - **OK**: primary **Continue to sign**, secondary **Cancel**.
     - **WARN**: primary **Don't sign**, secondary **Sign anyway**. Sign anyway needs the checkbox "I understand {n} contract(s) here have no build proof."
     - **BLOCK**: primary **Don't sign**, no sign-anyway button. Show "This contract's code does not match its published source."
  5. Footer link "How Proofmark checks this" → `/how`.
- **States:**
  - inspecting: "Checking the contracts in this transaction…" with skeleton rows;
  - inspect failed: "We couldn't check this transaction: {message}" + **Try again** + **Cancel** (no sign path while the check failed);
  - signed: closes and the page toast shows the tx.

### 5.6 Docs `/docs` (P1)

- **Purpose:** integration for wallet and app teams.
- **Sections:**
  - "Check a transaction before signing", with the `@proofmark/guard` install + 10-line example;
  - "Add a badge to your README", with markdown;
  - "API", listing the endpoints from BACKEND_SPEC §4 in a short table;
  - "Get full proof for your own contract", with the release workflow steps.
- **States:** static.

### 5.7 How we verify `/how` (P1)

- **Purpose:** honest explanation of each level and its limits.
- **Content:**
  - each label with what it proves and doesn't prove;
  - SEP-58 rebuild vs SEP-55 GitHub record;
  - that we also check the GitHub signature;
  - that verified does not mean safe or audited;
  - that "unverified/" Registry names are about the name;
  - which verifiers we read (our rebuild via `@colibri/build-verification`; Stellar Expert if shipped).
- **States:** static.

### 5.8 Code fingerprint `/w/[network]/[hash]` (P1)

- **Purpose:** same verdict and proof as 5.3, keyed by code hash.
- **Content:** list of contracts using this code.
- **Data:** `GET /v1/wasm/:network/:hash`.

### 5.9 404 (P0)

"This page doesn't exist. Search for a contract instead." with the search box.

## 6. Components

| Component | Props | Variants / states | Accessibility |
|---|---|---|---|
| `SearchBox` | `defaultValue?`, `onSubmit(q)`, `examples?: {label, q}[]` | idle, submitting, error text | `role="search"`, label "Search contracts", Enter submits, `/` focuses it |
| `VerdictPill` | `level`, `label` | MATCHED, ATTESTED, BUILT_IN, NONE, MISMATCH | Text always present (never color alone) |
| `VerdictBanner` | `verdict`, `checking?` | per level + checking | `aria-live="polite"` while checking |
| `FactList` | `items: {label, value, copy?, href?}[]` | — | `dl` semantics |
| `CopyField` | `value`, `display?` | idle, copied | Button label "Copy {label}"; announce "Copied" |
| `ProofRow` | `check: Check` | per status; expandable | Disclosure button with `aria-expanded` |
| `TxLink` | `hash`, `network` | — | Opens explorer in new tab; label "View transaction on Stellar Expert" |
| `ActivityList` | `items`, `loading`, `error`, `onRetry` | loading, empty, error, list | List semantics |
| `GuardPanel` | `open`, `result?`, `loading`, `error?`, `onSign`, `onCancel` | OK, WARN, BLOCK, inspecting, failed | Modal: focus trap, Esc = Cancel, initial focus on the safe button |
| `GuardContractRow` | `contract: GuardContract` | per level | — |
| `AccountCard` | `address`, `balances`, `status` | setting up, ready, failed | Progress steps as an ordered list |
| `VaultCard` | `title`, `note?`, `vaultBalance`, `onDeposit`, `busy` | idle, busy, disabled (setup not ready) | Button label includes the vault name |
| `Toast` | `message`, `txHash?`, `tone` | success, error, info | `role="status"` |
| `EmptyState` / `ErrorState` | `title`, `body`, `action?` | — | — |
| `Skeleton` | `lines` | — | `aria-hidden` |

## 7. Copy

- **Pitch line (word for word):** Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.
- **Home headline:** "Know what you're signing."
- **Home sub:** the pitch line.
- **Search placeholder:** "Registry name, contract ID or code fingerprint"
- **Example chips:** "orbit-vault", "Orbit Vault (copycat)", "Blend pool factory (testnet)"
- **CTA:** "Try the before-you-sign check"
- **How it works:**
  1. "We find the code a contract runs."
  2. "We check it against its published source: we rebuild it, and we check GitHub's signed build record."
  3. "Wallets and apps show you the result before you sign."
- **Verdict labels:** "Verified: rebuilt and matched" · "Verified: built by GitHub" · "Built into Stellar" · "Not verified" · "Does not match its source"
- **Proof rows:**
  - "Rebuilt from source", with statuses "Matched", "Didn't match", "Rebuilding…", "No rebuild info", "Couldn't finish";
  - "Built by GitHub", with statuses "Signed record found", "Record doesn't match", "No record", "Checking…".
- **On-chain:** "Recorded on Stellar testnet"
- **Badge:** "Show this in your README"
- **Demo banner:** "Orbit Vault is a demo app on Stellar testnet. Proofmark checks every transaction before you sign it."
- **Guard:**
  - title "Before you sign";
  - buttons "Continue to sign", "Don't sign", "Sign anyway", "Cancel";
  - checkbox "I understand {n} contract(s) here have no build proof."
- **Toasts:**
  - "Deposited 10 USDC";
  - "Copied";
  - "Not signed. Nothing left your account."
- **Errors:**
  - "Stellar testnet isn't answering right now. Try again in a minute.";
  - "We couldn't check this transaction: {message}";
  - "You've checked this a lot. Try again in a minute."

## 8. Interaction and feedback

- Search validates on submit; inline hint under the box for the invalid case.
- Contract page polls while checks run and animates the verdict change once (respect reduced motion).
- Guard opens immediately in its inspecting state.
  - The safe button is focused first.
  - Sign anyway stays disabled until the checkbox is ticked.
- Deposit buttons are disabled while setup runs and while another transaction is in flight.
- After **Don't sign**, toast "Not signed. Nothing left your account."
- Keyboard: `/` focuses search; Esc closes the Guard as Cancel; all actions reachable by Tab.
- Motion: GSAP via `@gsap/react` for entrances and the verdict change; Lenis smooth scrolling on GSAP's ticker, off under `prefers-reduced-motion`; `data-lenis-prevent` on the Guard's scrollable list and any modal body.

## 9. Responsive and accessibility

- Breakpoints: 640, 1024, 1280.
- Below 640:
  - vault cards stack;
  - the Guard becomes a full-height sheet;
  - long IDs shorten with copy buttons.
- WCAG AA:
  - contrast;
  - visible focus;
  - 44 px tap targets;
  - status never by color alone;
  - all icons labelled or hidden;
  - `lang="en"`.

## 10. Design direction

`TO BE PROVIDED BY USER`. Do not invent colors, fonts or themes. Tokens needed:

- **Palette:** background, surface, text, muted text, border, accent, plus five semantic status tokens: verified, built-in/neutral, warning (Not verified), danger (Does not match), info (checking).
- **Type:** display, body and mono families; scale.
- **Spacing:** scale.
- **Radius:** scale.
- **Elevation:** for the Guard dialog.
- **Motion:** durations and easing for entrances, the verdict change and the dialog.

When `SITE.md` or `docs/design-system/` exists, use it and remove this list.

## 11. State and data fetching

- TanStack Query for server data; keys:
  - `["activity"]`
  - `["contract", network, id]`
  - `["lookup", q]`
  - `["demo-config"]`
- Parse every response with the Zod schemas from `packages/shared`; a parse failure shows the error state and logs once.
- Contract page: `refetchInterval` 5000 while any check is `QUEUED` or `RUNNING`, otherwise off.
- Demo keypair and balances live in a small Zustand store; nothing about it is sent to the API except the public address.
- Guard calls go through `@proofmark/guard` so the demo uses the same package wallets would.

## 12. Real-product checklist

- [ ] No dead links or buttons; no console errors or warnings.
- [ ] Recent checks show real, recent activity.
- [ ] Favicon, page titles ("Proofmark: {contract name or short ID}"), and Open Graph image set.
- [ ] Home explains the product in one screen.
- [ ] 404 page works.
- [ ] Works on a phone, including the Guard sheet.
- [ ] The golden path runs cold in a private window with no wallet.
- [ ] README lists contract IDs and the three transaction hashes.

## 13. Build order and cut list

### P0

- [ ] Next.js app scaffold with shared types, TanStack Query, GSAP and Lenis setup.
- [ ] Layout, nav and footer; 404.
- [ ] `SearchBox`, `/search`, Home with `ActivityList`.
- [ ] Contract page with `VerdictBanner`, `FactList`, `ProofRow`, polling, Check again.
- [ ] `/demo`: account setup, `VaultCard`s, deposit transaction building.
- [ ] `GuardPanel` wired to `@proofmark/guard`; sign and submit; submitted callback.
- [ ] All states and copy from §5 and §7; mobile pass; cold-run test of the golden path.

### P1

- [ ] Badge block on the Contract page.
- [ ] `/docs`, `/how`, `/w/[network]/[hash]`.
- [ ] Reset account on `/demo`.
- [ ] Optional real-wallet signing through Stellar Wallets Kit alongside the throwaway account.

### Cut

- Browser extension.
- User accounts and saved lists.
- Full source viewer or diff.
- Mainnet signing.
- Dark/light theme toggle unless the design direction asks for it.
- Charts.
