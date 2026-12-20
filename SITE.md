# SITE.md: Proofmark

Read this before touching any page. `FRONTEND_SPEC.md` decides what each screen does; this file and the approved page decide how it looks and flows. Read **Corrections** and **Never** first.

## 1. Purpose

- **Site type:** product site and working app for a dev tool (Stellar Hacks: Full Orbit entry).
- **Visitor:** a person about to sign a Soroban transaction; wallet, app and explorer teams; hackathon judges.
- **Goal:** within five seconds, know that Proofmark tells you whether a contract runs its published source before you sign, then click **Try the before-you-sign check** (golden path step 3) or an example chip (step 2).
- **Motion level:** expressive. One named moment and the hovering seal (section 8); everything else is quiet.
- **Theme:** light theme (see 2).

## 2. Theme: light, "The gap before the touch"

| Layer | In this site |
|---|---|
| Idea | A hand made of code and a person's hand reach toward each other. The check happens in the gap, before they touch. |
| Hero and section art | ASCII hands (section 3 of the home page), dotted seal with a check (close), pixel-dot icons (audience cards) |
| Type and colour | Inter + Geist Mono; black ground, cyan #1ACFDF for code and proof, amber for "not verified", ice-blue band for the explainer |
| Materials and light | Dots and text characters only, low opacity (0.16–0.96), no gradients except the faint amber glow behind the gap chip. Never on body text, forms, tables or buttons. |
| What stays plain | Body text, search, forms, tables, verdict pills, code blocks, footer |

## 3. Reference: neon.com (overall feel and design system core, not a copy)

Measured 20 Dec 2026 at 1440 × 900 and 390 × 844.

| What | neon.com (m = measured, e = estimated) | Taken for Proofmark |
|---|---|---|
| Type | Inter 400 everywhere, headings 36–72px with −0.04em tracking (m); body 16–18px (m); hero h1 56px, h1:body 3.5× (m); GeistMono 12px caps labels (m) | Inter 400 headings with −0.04 to −0.045em; h1 72px (4.5× body); Geist Mono for data. Mono labels only where they carry data, in sentence case. |
| Two-tone headings | Lead sentence white, rest grey #94979E (m) | Same device on section headings |
| Space | 1280–1425px content, 32px side margins (m); sections 0.8–3.6 screens tall (m) | 1280px content, 32px margins, 140–160px section padding |
| Colour | Black, greys #C9CBCF / #94979E / #303236, one green accent, mint light band #E4F1EB, dark band #18191B (m) | Black, greys, cyan #1ACFDF, ice band #E3F3F5, dark band #141618 |
| Media | Product UI as art (staggered cards), dithered 3D globe and slab renders (m) | Staggered product cards; ASCII hands; dotted seal |
| Rhythm | Black, black, black + art, light band, dark band, black close, rich footer (m) | Same order, see section 4 |
| Buttons | White pill 44px, outline pill (m) | Same |
| Motion | Pinned scroll sections, typing terminal, chart toggles (e) | One moment and the seal (section 8) |

What makes Neon feel premium, as decisions: (1) the product UI itself is the art; (2) one big dithered object per long section; (3) the headline is quiet (regular weight) but very large, and grey continuation text sets the pace.

Never taken from Neon: logo, copy, artwork, customer logos, the green accent, the globe.

## 4. Sections (home `/`)

Story: what it is → why it matters (most code can't prove itself) → the Guard catches a copycat → it's happening live → how a verdict is made → who it's for → add it to your app → check one now.

| # | Section | Question it answers | Dominant | Layout, width | Height | Background | Media | Headline | Motion |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Announcement bar | What's new? | Text | full | 36px | #0A1C1E | — | "Proofmark is live on Stellar testnet." | none |
| 1 | Hero | What is this, what do I do? | h1 72px | left, 1280 | 1.3 screens | black + grid lines | Staggered card strip (verdict, Guard, recent checks, badge, fingerprint) | "Know what you're signing." | card strip rises on load (choreograph) |
| 2 | The gap | Why should I care? | ASCII hands + gap chip | full bleed art | 1.4 | black | ASCII hands | "Most Stellar contracts can't prove their code yet." | **Moment 1** + wave |
| 3 | Same button | What does Proofmark do about it? | Two Guard panels | split 50/50, full width rules | 1.1 | black, no grid | Product UI | "Same button. Different code." | none, results already shown |
| 4 | Recent checks | Is it real? | List | 5/7 columns | 0.9 | black | Live data | "Checks on Stellar testnet, as they happen." | new rows slide in (live) |
| 5 | How a verdict is made | Can I trust it? | Sticky nav + panels | 260px nav + content | 3+ | ice #E3F3F5 | Terminal, GitHub record, chain, Guard flow | "How a verdict is made." | nav follows scroll; terminal types once |
| 6 | Who it's for | Is this for me? | Four cards | 4 equal columns (the one card grid) | 0.6 | #141618 | Pixel icons | "One verdict, wherever people sign." | none |
| 7 | Add it | How do I use it? | Badge + code | 2 columns | 0.6 | #141618 | Code | "Show people your contract is the code in your repo." | none |
| 8 | Close | What now? | h2 64px + seal | 6/6 | 0.8 | black + grid lines | Dotted seal | "Check a contract before your next signature." | seal hovers (see 8) |
| 9 | Footer | Where's everything? | — | 5 columns | 0.5 | black | — | — | none |

Golden path start: the example chips and **Try the before-you-sign check** in the hero (one click from the first screen); repeated in the close.

### Other key pages (short form; behaviour in FRONTEND_SPEC §5)

- **Contract page `/c/[network]/[id]`:** left: name 44px, verdict pill large, one-sentence explanation, **Try the before-you-sign check** (white pill) and **Check again**. Right: proof rows in a bordered table. Below: "Show proof details" (collapsed), "Recorded on Stellar testnet" row with tx link, badge box (same as home section 7). Black, grid lines behind the header only. First visit for an unknown contract: verdict area shows "Checking…" pill (cyan, pulsing dot) and proof rows fill in live.
- **Demo `/demo`:** demo banner in the announcement-bar style (#0A1C1E). Two vault cards side by side (copycat labelled), each with **Deposit 10 USDC**. The Guard is a modal using the exact dialog from home section 3 (amber alert row, **Don't sign** primary when anything is unverified). Toasts bottom-centre. No grid.
- **Search `/search`:** search box as in hero, results as the recent-checks list style. Empty: "No contract found for "{q}". Try a contract ID or a Registry name." with the three example chips.
- **How we verify `/how` (P1):** the ice band layout from home section 5 as the whole page; SEP numbers allowed here.
- **Docs `/docs` (P1):** two-column docs: sticky left nav (same style as section 5), content max 720px, code blocks as in section 7.
- **Code fingerprint `/w/...` (P1):** hash in Geist Mono cyan 20px, list in recent-checks style.
- **404:** small ASCII code hand alone (left half of the art), "This page doesn't exist." and the search box.

## 5. Approved design

- `docs/design/approved/home.html` (desktop and 390px in one file)
- `docs/design/approved/home-1440.png`, `docs/design/approved/home-390.png`
- `docs/design/approved/hands-wave.html` (the approved wave through the hands)
- Design system: `docs/design-system/` (open `gallery.html`)
- Earlier directions (not approved, for reference only): `docs/design/directions/a-ledger.html`, `b-seal.html`, `c-signing.html`

## 6. Scale (measured from the approved page)

- **Colour:** `--bg #000000`, `--raise #141618`, `--line #26292C`, `--line-2 #3A3E43`, `--text #FFFFFF`, `--soft #C9CCD1`, `--muted #8E949B`, `--dim #5F646B`, `--accent #1ACFDF`, `--accent-ink #00262A`, `--accent-wash rgba(26,207,223,.12)`, `--ice #E3F3F5`, `--ice-2 #CFE8EC`, `--ice-ink #0C1E21`, `--ice-muted #4B6266`, `--warn #F0A544`, `--wave #E7F7F9` (hands wave only), `--warn-wash rgba(240,165,68,.12)`, `--bad #F2655A`, announcement `#0A1C1E`.
- **Verdict colours:** Verified (both kinds) = accent; Built into Stellar = soft on white 7%; Not verified = warn; Does not match = bad; Checking = accent with pulsing dot.
- **Type (desktop / 390):** h1 72 / 44, line-height 1.02, −0.045em; section h2 48 / 28, line-height 1.1, −0.04em; "Same button" h2 60 / 40; close h2 64 / 40; panel h3 36 / 26; mono highlight heading 46 / 24 Geist Mono; hero sub 20 / 17; lede 19 / 17; body 16; small 14–15; mono data 12–13.5; stat numbers 88 / 64. Weights: Inter 400 headings, 500 buttons and labels, 600 logo and card titles.
- **Space:** content 1280px, side margin 32 / 20px; section padding 140–160 / 96px; grid line cell 44px at 5.5% white.
- **Radius:** pills and buttons 999px; dialog 14px; boxes 12px; cards and panels 6–10px; chips 8px.
- **Elevation:** Guard dialog `0 30px 80px -20px rgba(0,0,0,.9)`; gap chip amber glow `0 0 60px rgba(240,165,68,.12)`.
- **Buttons:** 44px high (36px in nav), 24px side padding; white primary, outline secondary, cyan only for **Don't sign** and the copycat-safe action.

## 7. Imagery

| Asset | Medium | Source | Licence | Size | Status |
|---|---|---|---|---|---|
| ASCII hands | Text characters on canvas, generated from a brightness grid | User's image `art/hands-source.jpg` (code hand: `art/hands-finished.jpg`, the same picture with its fingers completed in Gemini), after Michelangelo's *Creation of Adam* (public domain) | **Confirm the source image is ours to use.** If it came from the web, regenerate with the prompt below. | 260 × 57 character grid, full width | Done (still) |
| Dotted seal | Halftone dots on canvas, code-drawn | Original | Ours | 600px tall | Done (still); stand-in for the 3D version |
| Pixel icons | 9 × 9 dot grids | Original | Ours | 54px | Done |
| Product UI | HTML | Ours | Ours | — | Done |

Prompt to regenerate the hands (Gemini or ChatGPT), only if the current source isn't ours:

> A wide 3:2 black image. On the right, a realistic human hand and forearm in black-and-white pencil-etching style, index finger extended to the left, lit from the upper left. On the left, a matching hand made entirely of small evenly spaced white dots (halftone), reaching to the right. The two fingertips almost touch, with a clear gap between them in the centre. Pure black background, no text, no logos, high contrast, nothing else in the frame.

## 8. Motion plan

Tools: **GSAP** (`@gsap/react`, ScrollTrigger, SplitText where used) and **Lenis** on GSAP's ticker, as set up in the blueprint skill. Lenis off and GSAP moments replaced by their final frame under `prefers-reduced-motion`.

**Moments for wow-web (permission to exceed the default motion budget here):**

1. **The gap** (home section 2). Trigger: ScrollTrigger scrub over the hands themselves, start "top bottom", end "center 65%", so they meet while both are still fully on screen. The two ASCII hands start further apart (code hand −12% x, person's hand +12% x) with characters scrambled; as you scroll they drift toward each other and resolve into the hands, and stop short of touching. At the end, the gap chip fades in reading "Checking…" (cyan, pulsing dot) and flips once to **Not verified: no build proof** (amber). Canvas 2D, redraw only when progress changes; no WebGL needed. Must end exactly on the approved still frame.
   **Then the wave** (from Immunefi's click echo, Cage's idea, approved 20 Dec): the instant the hands meet, while the chip still reads "Checking…", an ice-white wave (#E7F7F9, its own colour, not either hand's) flows through both hands from the fingertips back to the wrists in 1.1s, with a smaller second crest behind it. It stays inside the hands: characters it crosses thicken and turn ice white while the rest of both hands dims to 62%, then everything settles back to the still frame. Clicking the gap chip replays the wave and reruns the chip (Checking… → its verdict). The chip is a real button: "Run the check again". Reduced motion: no wave; clicking just reruns the chip text. Approved demo: the "Proofmark hands wave" artifact; code in `docs/design-system/components/GapSection/preview.html`.
2. **The Guard catches the copycat** (home section 3): no motion. Both dialogs show their finished result, with the amber alert on the copycat, as soon as they scroll into view. They never show "Checking…" (Cage, 20 Dec).

**The closing seal** (home section 8, Cage's idea, 20 Dec): it hovers for as long as it is on screen. It floats above a dotted shadow that tightens as it rises, turns slowly, its ring orbits, and it leans toward the cursor. Same dots as the still seal, Canvas 2D on GSAP's ticker, paused off screen, still frame under reduced motion. It is the only endless motion on the site.

**Everything else:** hero card strip rises in a stagger on load (choreograph, under 700ms total); recent-check rows slide in when new data arrives; sticky nav in section 5 follows scroll; the rebuild terminal types once on enter. Controls follow emil-design-eng timing (under 300ms). No fade-up on every section.

## 9. Never

- Don't copy Neon's logo, copy, art, globe, customer logos or green.
- No grid lines in the "Same button. Different code." section.
- No invented logos, testimonials, user counts or partner claims. Stat figures are read from the API; sample figures are labelled.
- No "bytecode", "attestation", "footprint" or SEP numbers in primary UI (fine on `/how` and in the footer).
- No middle-dot separators, no caps tracked labels, no 01/02/03 on things that aren't steps.
- Cyan is never decoration on body text; amber only means "not verified".
- Don't use cage4d-ui unless Cage asks.
- Never let motion hide a control or delay the golden path buttons.
- No Immunefi effects beyond the wave through the hands (no scrambled button labels, no page-wide click echo, no cursor-reveal grid). Never copy their art, magenta palette or type.

## 10. Corrections

- 20 Dec: mix directions, keep **Ledger (A)** as the base.
- 20 Dec: take B's copycat-vs-real comparison and C's grid-line background; keep Inter + Geist Mono.
- 20 Dec: **no grid in the "Same button. Different code." section** (grid stays behind hero and close only).
- 20 Dec: page felt lean next to Neon. Added announcement bar, status line, a big art section, the sticky "How a verdict is made" deep dive, audience cards and a fuller footer.
- 20 Dec: from Immunefi's site, take **only the click echo, as a wave through the hands**: it plays when the hands arrive and again on clicking the gap chip. No button scramble, no click echo elsewhere, no cursor reveal.
- 20 Dec: the ripple must follow the hands: a wave that flows **through** the hands, in a colour that is neither hand's, no rings outside them, 1.1s (sped up from 1.6s).
- 20 Dec: blue didn't fit the theme; wave is **ice white (#E7F7F9)**, with the hands dimming to 62% while it passes so it reads on the grey hand.
- 20 Dec: replace the contract-dot sphere with **ASCII art of the hands** from Cage's reference, at the sphere's low opacity. Added the verdict chip in the gap between the fingertips; the scroll-in of the hands is Moment 1.
- 20 Dec: the closing seal should **hover continuously**, not sit still.
- 20 Dec: the hands must meet, and the wave must start, **while both hands are fully on screen**. The first version finished so late that people had scrolled past.
- 20 Dec: "Same button. Different code." shows its **results already loaded**, never "Checking…" on scroll. Moment 2 is dropped.
- 20 Dec: nothing on the page may **trap scrolling**. Only a panel that really scrolls by itself (the Guard's list) gets `data-lenis-prevent`.
- 20 Dec: the highlighted heading's lines must **not overlap**; leave a small gap between the highlight bars.
- 20 Dec: the code hand keeps its **original outline**, with its fingers completed. It is traced from Cage's finished picture (`art/hands-finished.jpg`, made with Gemini from the original). Don't replace the hand or change its shape. The approved still keeps the old cut.
- 20 Dec: **no badge above the hero headline**. The "Checks contracts on Stellar testnet…" pill read as AI-made; the hero starts at the h1. The approved still keeps it. Don't add eyebrow pills elsewhere.

## 11. Skills, in order

| Step | Skill | What it does here | Who runs it |
|---|---|---|---|
| Foundation | reference-design-system | Tokens and components from `docs/design/approved/home.html` into `docs/design-system/` | Claude |
| Still build | emil-design-eng | Press, hover, focus states on buttons, chips, pills, dialog | Claude |
| Still build | ask-sonner | Toasts on `/demo` ("Deposited 10 USDC", "Copied", "Not signed. Nothing left your account.") | Claude |
| Still build | **/pick-ui-library** | The Guard modal, menus | Cage types it |
| Motion | wow-web | Moment 1 and the hovering seal | Claude |
| Motion | choreograph | Hero card strip, section 5 terminal | Claude |
| Check | break-ui | Long contract names, empty recent checks, huge counts | Claude |
| Check | accessibility-review | Contrast of grey text and pills, keyboard on the Guard modal | Claude |
| Check | **/review-animations** | After motion is in | Cage types it |
| Afterwards | **/learn-taste** | If the same correction comes up twice | Cage types it |

When advice conflicts: Cage's words and corrections, then this file and the approved page, then the skill leading the step, then everything else.
