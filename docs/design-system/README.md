# Proofmark Design System

Proofmark tells anyone about to sign a Stellar transaction whether the contract's code matches its published source. This system holds the parts of the approved Proofmark site: black ground, one cyan for proof, one amber for "not verified", big quiet Inter headlines and real product UI as the art.

**Where it comes from.** `SITE.md` and the approved page (`docs/design/approved/home.html`) lead. Values here were measured from that page. If a token would change how the approved page looks, the page wins. The look takes Neon (neon.com) as its core reference, adapted for Proofmark; nothing is copied from it.

## Voice and content

Plain words for a person about to sign. Every verdict is one label plus one sentence. Technical proof sits behind "Show proof details".

| Do | Don't |
|---|---|
| Know what you're signing. | Trustless verification infrastructure |
| Not verified: no build proof | Attestation missing (DSSE) |
| code fingerprint | Wasm hash, bytecode hash |
| Checks on Stellar testnet, as they happen. | Real-time on-chain analytics |
| Not signed. Nothing left your account. | Transaction aborted successfully |
| Stellar testnet isn't answering right now. Try again in a minute. | Oops! Something went wrong |

- Sentence case everywhere. No middle-dot separators, no tracked capitals.
- Never use "bytecode", "attestation", "DSSE", "in-toto", "provenance", "footprint" or SEP numbers in primary UI. SEP numbers are fine on `/how` and in the footer.
- Never "secure" as a promise, never "trustless".
- Sample figures are labelled "Sample figures". No invented logos, testimonials or user counts.
- Demo names: user Tobi, app Orbit Vault, Registry names `orbit-vault` and `orbit-token`, the copycat "Orbit Vault (copycat, for the demo)".

## Colour

One theme, dark. Black ground, white text, greys for pace, cyan for proof, amber for missing proof.

- `bg` black for every dark section; `raise` for the one raised band; `panel` and `dialog` inside cards and the Guard.
- `accent` (#1ACFDF) means proof or code: Verified pills, the code hand, the badge, the **Don't sign** fill. Never decoration on body text.
- `warn` (amber) means "not verified" and nothing else.
- `wave` (ice white) is only the wave through the hands.
- `bad` (red) means "does not match its source" only. It is the smallest colour in the system.
- `ice` is the single light band ("How a verdict is made", `/how`). On ice use `ice-ink`, `ice-muted` and `ice-accent` (the bright accent fails contrast there).
- Contrast is checked: every text token passes 4.5:1 on its ground (see each token's note). `dim` was lifted from the approved page's #5F646B to #7D838A to pass.

### Verdict mapping

| Verdict | Pill | Badge right half | Copy |
|---|---|---|---|
| `verified_rebuilt` | `pm-pill--verified` | accent | Verified: rebuilt and matched |
| `verified_github` | `pm-pill--verified` | accent | Verified: built by GitHub |
| `builtin` | `pm-pill--builtin` | grey | Built into Stellar |
| `unverified` | `pm-pill--unverified` | warn | Not verified (short) / Not verified: no build proof |
| `mismatch` | `pm-pill--mismatch` | bad | Does not match its source |
| `checking` | `pm-pill--checking` | — | Checking… |
| Guard stop | `pm-pill--unverified` | — | Stopped: not verified |
| Guard allow | `pm-pill--verified` | — | Signed: all verified |

"Not verified" never looks like a pass or a neutral. "Checking…" never looks verified.

## Type

- **Inter** (400 headings, 500 buttons and labels, 600 logo and card titles) and **Geist Mono** (ids, hashes, code, the highlighted heading). Both from Google Fonts.
- Headlines are large and regular weight with tight tracking (−0.04 to −0.045em). Section headings are two-tone: a white lead sentence, then a grey continuation (`<em>` inside `pm-heading`).
- Scale (desktop / phone): hero 72/44, close 64/40, Same button 60/40, section 48/28, panel 36/26, verdict 40/28, stat 88/64, sub 20/17, lede 19/17, body 16, small 14, pill 13, mono 12.5.
- One mono highlighted heading only: "Most Stellar contracts can't prove their code yet." (`pm-mark`).
- Lines under 70 characters for body text.

## Layout and spacing

- Content 1280px, side margin 32px (20px on phones). Sections 140–160px top and bottom (96px on phones).
- Page order: announcement, hero with card strip, the hands, Same button, recent checks, the ice band deep dive, who it's for, add it, close, footer. Neighbouring sections change background, width or density.
- Grid lines (`grid`, 44px) only behind the hero and the close. Never in the Same button section.
- The audience cards are the only grid of equal cards.

## Shape and depth

- Pills and buttons fully round; dialog 14px; boxes 12px; boards 10px; product cards 6px top corners.
- Hairlines (`line`, `line-2`) do the separating. Shadows only on the floating Guard dialog, the terminal on ice, and the amber glow of the gap chip.

## Motion

GSAP (`@gsap/react`, ScrollTrigger) and Lenis on GSAP's clock. Under `prefers-reduced-motion`: no Lenis, every moment shows its final frame.

- Controls: 120ms press and hover (`dur-press`), 200ms pill changes, 280ms dialog open, 60ms stagger.
- **Moment 1, The gap:** the hands drift together on scroll and resolve from scrambled characters, stopping short; the chip goes Checking… then Not verified; then the **wave**: one ice-white wave (`wave`, #E7F7F9, 1.1s, two crests; the hands dim to 62% while it passes) flows through both hands from the fingertips to the wrists, inside the hands only. Clicking the chip replays it. Adapted from Immunefi's click echo, and only here.
- **Moment 2, The Guard catches the copycat:** rows resolve one by one, the amber alert slides in, **Don't sign** lights; then the real vault ends on **Continue to sign**.
- No fade-up on every section. No scrambled button labels.

## Imagery

- Text-character art (the hands), dotted halftone (the seal), 9 × 9 dot icons, and real product UI. All dim (0.16–0.96 opacity), black ground, no photos, no gradients.
- Icons in UI: Tabler outline, 1.5px stroke, 18px, `soft` or `muted`.

## Rules from the product

- Every screen has loading, empty, error and success states. Copy comes from FRONTEND_SPEC §7.
- One primary (white) action per screen. Cyan button only for the safe choice in the Guard.
- Never invent a verdict. Most third-party contracts honestly show "Not verified".
- Testnet only. No wallet or account needed for the golden path.

## Components

Button, VerdictPill, SearchBox, AnnouncementBar, Nav, ProductCard, GuardDialog, VerdictBlock, GapChip, RecentChecks, StatCard, BadgeSnippet, CodeBlock, RebuildTerminal, DeepDiveNav, AudienceCard, Toast, Footer, and three full sections from the approved page: HeroSection, SameButtonSection, GapSection. Classes use the `pm-` prefix in `components/bundle.css` and read only tokens.
