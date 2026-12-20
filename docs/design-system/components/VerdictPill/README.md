# VerdictPill

One label for one verdict, with a dot so colour is never the only signal.

## Mapping (verdict enum → class → copy)
| Verdict | Class | Copy |
|---|---|---|
| `verified_rebuilt` | `pm-pill--verified` | Verified: rebuilt and matched |
| `verified_github` | `pm-pill--verified` | Verified: built by GitHub |
| `builtin` | `pm-pill--builtin` | Built into Stellar |
| `unverified` | `pm-pill--unverified` | Not verified (short) / Not verified: no build proof (full) |
| `mismatch` | `pm-pill--mismatch` | Does not match its source |
| `checking` | `pm-pill--checking` | Checking… |
| Guard `allow` | `pm-pill--verified` | Signed: all verified |
| Guard `stop` | `pm-pill--unverified` | Stopped: not verified |

## Rules
- "Not verified" never looks like a pass or a neutral: it is always amber.
- "Checking…" is an outline with a pulsing dot (still under reduced motion); never shown as verified.
- Use the full label wherever there's room; the short one only in tight lists.
