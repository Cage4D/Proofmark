# GuardDialog

The before-you-sign check: every contract a transaction touches, its proof, and a safe default button.

## Anatomy
Title "Before you sign", one-line summary, amber alert (stop only), one row per contract (name, short id, pill), acknowledgement checkbox (stop only), two buttons.

## States
- **Stop** (any contract Not verified or Does not match): primary is cyan **Don't sign**; **Sign anyway** stays disabled until the checkbox "I understand {n} contract(s) here have no build proof." is ticked.
- **Allow** (all verified or built in): white **Continue to sign**, ghost **Cancel**.
- **Checking**: rows show `Checking…` pills; buttons disabled.
- **Error**: "We couldn't check this transaction: {message}" in the alert style, with **Cancel** only.

## Rules
- Never default to signing when anything is unproven. "Not signed. Nothing left your account." is the toast after Don't sign.
- Modal: focus trapped, Escape = Don't sign / Cancel, `data-lenis-prevent` on its scroll area.
