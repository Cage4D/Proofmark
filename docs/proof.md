# The proof trail

Everything behind the claims in [README.md](../README.md), on Stellar testnet and public GitHub runs. `node scripts/check-chain.mjs` checks the main ones for you.

## `orbit-vault`: rebuilt and matched

The contract, its code and every transaction below are on Stellar testnet. Compare them with `GET /v1/contracts/testnet/CBKZXOHL2Z7XZHRPKUS7P5HSNAEFP2F5S6TN46EJU2FB42LHQ3LKIOZC` or on stellar.expert.

- **Contract:** `CBKZXOHL2Z7XZHRPKUS7P5HSNAEFP2F5S6TN46EJU2FB42LHQ3LKIOZC` (demo USDC token in constructor). Deployed on 29 Dec 2026 from the code already on testnet, so the fingerprint and the proof below are the same as for the earlier vault.
- **Wasm:** `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`, 2,518 bytes.
- **Build image (`bldimg`):** `docker.io/stellar/stellar-cli:30.1.0@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5` (amd64 single-architecture manifest; toolchain `1.100.1-x86_64-unknown-linux-gnu`).
- **Source archive (`source_uri`):** <https://github.com/Cage4D/Proofmark/releases/download/source-archive/source.tar.gz>
- **Source archive fingerprint (`source_sha256`):** `84d0f996ce9cc53c78f4babb7c104d698beef0f87e4fafe8b3623d6f23a8b4e7` (`git archive HEAD:contracts/orbit-vault`, top-level dir `orbit-vault/`, created from commit `f33a4ce`; the contract sources are unchanged in later commits).
- **Source repo (`source_repo`):** `github:Cage4D/Proofmark`.
- **Recorded build fields:** `bldopt: --locked`. The Wasm's `contractmetav0` carries `rsver`, `rssdkver`, `cliver`, `source_repo`, `bldimg`, `source_sha256`, `source_uri`, `bldopt`.
- **SEP-55 GitHub attestation:** `actions/attest-build-provenance` in [release-orbit-vault.yml run 50688281055](https://github.com/Cage4D/Proofmark/actions/runs/50688281055) — subject digest `sha256:e866b142…e384f6`, commit `5216fb47ab590c01f368447c728067e16be55ffc`.
- **SEP-58 rebuilds that produced the identical hash `e866b142…e384f6`:**
  1. `release-orbit-vault.yml` run `50688281055` (GitHub runner, pinned image).
  2. Local Docker rebuild via `pnpm worker:rebuild --check cmxwf56dt0006mff1eapd908n` (callback accepted over the signed endpoint).
  3. GitHub `rebuild.yml` run [50690643191](https://github.com/Cage4D/Proofmark/actions/runs/50690643191) (`rebuild-result` artifact: `PASSED`, original = rebuilt).
  4. GitHub `rebuild.yml` run [51442085605](https://github.com/Cage4D/Proofmark/actions/runs/51442085605) on 23 Dec 2026 (`check=cmy0n8ltl0009iv3gkiw042bk`, `wasm=e866b142…e384f6`), dispatched by the hosted API and applied by its rebuild poller (`PASSED`, original = rebuilt). This run produced the 23 Dec on-chain `MATCHED` record below.
  5. GitHub `rebuild.yml` [run 52478403750](https://github.com/Cage4D/Proofmark/actions/runs/52478403750) on 29 Dec 2026, dispatched by the API's current host (`PASSED`, original = rebuilt). This run produced the current on-chain record.
- **Current verdict:** `MATCHED`, tx [`b954d944…874cd0`](https://stellar.expert/explorer/testnet/tx/b954d944d599aef90ba47b958855844f2b7585cbbcb1c903f163c7a963874cd0).
- **Earlier verdicts, recorded in the verdict contract we used until 26 Dec 2026:**
  - `ATTESTED` first, once the GitHub attestation was found: tx `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89` (ledger 6356426).
  - `MATCHED` when the local rebuild callback arrived: tx `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc` (ledger 6356511). `verdicts.get(e866b142…e384f6, verifier)` stored level 2 with this transaction, with evidence URI `http://127.0.0.1:4000/v1/wasm/testnet/e866b142…e384f6` (local API URL).
  - `MATCHED` recorded again by the hosted API on 23 Dec 2026 after the GitHub rebuild run above: tx `5f3d65f0c35c3df1ca47cd9b45461789bbbf0e66f0fc5e85a0ddb817be95ea81`. Its evidence URI is `https://proofmark-api-oahe.onrender.com/v1/wasm/testnet/e866b142…e384f6`.

## `proofmark-verdicts`: rebuilt and matched

The contract that holds our verdicts carries the same proof. It was deployed on 26 Dec 2026 and replaced an earlier one that had none.

- **Contract:** `CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O`
- **Wasm:** `f6a3e3644d902ba7701c9fb778d94e8492ead3286d241bb42c6ed8910b10b8b7`, 4,799 bytes, built in the same image as `orbit-vault`.
- **Source archive:** <https://github.com/Cage4D/Proofmark/releases/download/verdicts-source/source.tar.gz>, SHA-256 `56c9f8e6655517ab6b629789313c3e95e5a2ebe42a69c2173c9bed8fdfab24bc`, from commit `aaa1a8f`.
- **GitHub's signed build record:** [run 51904804061](https://github.com/Cage4D/Proofmark/actions/runs/51904804061)
- **Rebuilds that gave the identical hash:** [run 51905167107](https://github.com/Cage4D/Proofmark/actions/runs/51905167107) and, on 29 Dec 2026, [run 52478415280](https://github.com/Cage4D/Proofmark/actions/runs/52478415280)
- **Verdict recorded:** [`2814370f…ad7193`](https://stellar.expert/explorer/testnet/tx/2814370f1f402c89245776d96e13d2feefda89433247b4af13dc410f54ad7193) on 29 Dec 2026. Before that, with the earlier key: [`43623b5b…694665`](https://stellar.expert/explorer/testnet/tx/43623b5bd43ec879681613293978e6b11062ab988da56f3cddd854a055694665)
- **Keys:** its admin is `GAAZPH3MVIRFCA7BZ5UIBZLVPK6TF3EYQBMN4YKMPFVNOUWV5G35KK2T`, which only adds or removes verifiers. The API records with a different key, `GBFWKE5XA5VPWYAFVDTDKEGTCKPCY536FIWWUXF5AE3TOFZADG2NKCSE`, added on 29 Dec 2026 ([`b05d167a…d050bf`](https://stellar.expert/explorer/testnet/tx/b05d167a5ca3a6d64a2935d778d38313a09bd62480414cac02518ff746d050bf)) when the API moved to a new host. The key it replaced, `GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA`, was removed the same day ([`9e43b41a…f892be`](https://stellar.expert/explorer/testnet/tx/9e43b41a65b62472f4411c617dc0903f651aba2f5760a203692b465e94f892be)) and can't record any more.

When this contract replaced the old one, all verdicts were recorded again on it with the earlier key: `orbit-vault` in [`e6374b33…de0a65`](https://stellar.expert/explorer/testnet/tx/e6374b3310528b573082c59867514d716324f29469e850bd2a26bdc363de0a65), the mismatch fixture in [`6e14efcf…7fc242`](https://stellar.expert/explorer/testnet/tx/6e14efcf26355e116574107ca20e0460206c0a46c8eba8246edbfdbf3f7fc242).

## The mismatch fixture

To exercise the failure path with the real pipeline (not a fake verdict), a deliberately mislabelled fixture was uploaded and deployed:

- Fixture contract: `CAQR7PTJL4346MHFLGIIEQEVRTNXV3TNXTPDHJCSL5T6TIGFORDG7KOX`, wasm `0deb336907d3b78aec47389a4f90af6b5dd15b196b703e678cfac0dd32a6efac`.
- Its `contractmetav0` declares a tampered source archive instead: `source_sha256` `3fc5821dff7e047b3c21f2b05b0eca660f84c98544e7d61fdbc5c6922e378fcf`, `source_uri` <https://github.com/Cage4D/Proofmark/releases/download/source-archive/source-tampered.tar.gz> (same vault, but `deposit` credits 1 extra unit). The fixture was made by rewriting `contractmetav0` in a copy of the honest Wasm (custom section only; code untouched), uploading that Wasm and deploying it with the demo token as constructor argument. The declared source builds something else than what is on-chain.
- `rebuild.yml` run [50690309169](https://github.com/Cage4D/Proofmark/actions/runs/50690309169) rebuilt the tampered archive to `3fd970274b43ccc94a3414e2f8b28f254a28ea63abbd21d4f4cf467667de7c51`, which differs from `0deb3369…efac` → `SEP58_REBUILD FAILED` (`hash_mismatch`). Result relayed to the signed callback; verdict **MISMATCH** ("Does not match its source"), on-chain record tx `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4` (ledger 6356626), on-chain level 3.
- Rebuilt again on 29 Dec 2026 in [run 52478422283](https://github.com/Cage4D/Proofmark/actions/runs/52478422283), which GitHub marks as failed because the code didn't match. Current `MISMATCH` record: [`fe12302a…9a0b4a`](https://stellar.expert/explorer/testnet/tx/fe12302a8b64d81d89c19347a87a7853dd4c97d2378ec6961aa62ffd2e9a0b4a).
- The fixture is **not** part of the demo config or UI; it exists on testnet only to prove the verifier detects a source/code mismatch and records it.

## IDs and transactions, older ones included

- Verdict contract used until 26 Dec 2026, with no build proof: `CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC` (wasm `51421e05…c553e`)
- Current contracts, deployed on 29 Dec 2026: `orbit-vault` `CBKZXOHL2Z7XZHRPKUS7P5HSNAEFP2F5S6TN46EJU2FB42LHQ3LKIOZC`, `orbit-vault-copycat` `CB45FU6F6MEEO4QTSNJTI4PMV7SGFMNKURNG5RPKVQQEC7JIFWW4NM5K`, Demo USDC `CC5DMPN3PJ3WWKXPRFEGYVGYHS5VW53YK66F7JESTSQIVHR7QAOQKMMO`
- Real deposit into the current vault: `41a4d9376e61a122d901b591d1a24c2145b2b885ac24351521d629d1c1429cb0` (successful, 10 USDC, ledger 6501646, 2026-12-29T08:11:31Z, signed on the live [/demo](https://proofmark-puce.vercel.app/demo) with a throwaway account after the Guard returned `OK`)
- `orbit-vault` contract used until 29 Dec 2026: `CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN` (wasm `e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6`)
- `orbit-vault-copycat` contract used until 29 Dec 2026: `CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV` (wasm `2839a055…147b80`)
- Demo USDC SAC used until 29 Dec 2026: `CAK2HWLFOHEMBC3MNREYND4OAHG65G3GKMQT2SXYK5ZG4NZYYZ3BLECX`
- First verdict contract's verifier allowlist tx (`add_verifier`): `2233fae3173aa5c9910d9184dca9925ba81a518db9644bb377fbedad0b61971f`
- Verdict record tx (`orbit-vault`, `MATCHED`, 23 Dec: `5f3d65f0c35c3df1ca47cd9b45461789bbbf0e66f0fc5e85a0ddb817be95ea81`, recorded 23 Dec 2026 by the hosted API after the rebuild poller applied the GitHub run result). Each new check writes a new record, so the [contract page](https://proofmark-puce.vercel.app/c/testnet/CBKZXOHL2Z7XZHRPKUS7P5HSNAEFP2F5S6TN46EJU2FB42LHQ3LKIOZC) links the latest one
- Verdict record tx (`orbit-vault`, `ATTESTED`, intermediate — superseded): `17ca5ff45e83418dead4db9533e81e6a80564553ad5b123f87917019b8a66e89`
- Verdict record tx (`orbit-vault`, `MATCHED`, 20 Dec, superseded): `bbccf21f5731b083813f6c40941cbbe8e8c1c58a5b21d63213397057eade01cc`
- Verdict record tx (`orbit-vault`, `NONE`, 23 Dec, overwritten later the same day by a `MATCHED` record): `8919266bb2ec5d92d8b6085c7ae0d7c6a13b33e1585e8e53a469ec421b3d6780`
- Verdict record tx (mismatch fixture, `MISMATCH`): `a06bffe69d83756e5fa329fda4c3e6ab91518f15e9407271f4c49eba0d4f14a4`
- Earlier deposit tx: `f2eaaf0c1337d11570d83813ee9ad82ccc028f8bec13f2476b1642f38ecaf3e0` (successful, on the vault used until 29 Dec, `CD7MG…NJYN`, 10 USDC, ledger 6406329, 2026-12-23T19:48:23Z, signed on the live [/demo](https://proofmark-puce.vercel.app/demo) with a throwaway account after the Guard returned `OK`)
- Earlier deposit tx: `6293b106279a8cf2ace69664c4f1c40216d1396629ea06b2955fafbcc60a44cd` (successful, on the *previous* vault contract `CCVEP…D7`, 10 USDC, 2026-12-20T20:56:56Z, signed in `/demo` with a throwaway account)
- Copycat deposit attempt tx: none — the Guard returned `WARN` ("Orbit Vault (copycat, for the demo) isn't verified") and **Don't sign** was clicked, so nothing was signed or submitted.
- Previous `orbit-vault` deployment (kept on testnet, no build metadata, verdict `NONE`): contract `CCVEPGCJBJMZU3M5G564PYKGD5IURF4G4PHEDVHZF6L6XJCHS6OR23D7`, wasm `4991e12f…e3add9`. Its verdict record tx: `e766919572dd96ce7c141d454c2786e935e1c1f91d78ab497328937926ceb320`.
