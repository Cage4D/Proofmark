# Button

Pill buttons that say exactly what happens; white is the one main action per screen.

## Variants
- `pm-btn--primary` (white): the golden-path action. One per screen.
- `pm-btn--outline`: the secondary action beside it.
- `pm-btn--accent` (cyan): only the safe choice in the Guard, **Don't sign**.
- `pm-btn--ghost`: the risky or dismissive choice in the Guard (**Sign anyway**, **Cancel**).
- `pm-btn--s`: 36px, nav only. `pm-btn--square`: 10px radius, inside dialogs.
- `pm-cli`: an install command shown as a pill; it copies on click (toast "Copied").

## Rules
- Labels are verbs from FRONTEND_SPEC §7: "Try the before-you-sign check", "Continue to sign", "Don't sign", "Sign anyway", "Cancel", "Check", "Check again", "Copy".
- Hover and press within 120ms (`dur-press`); focus ring 2px accent.
- Never cyan for a normal call to action; cyan means "the safe choice".
