import { API_BASE } from "./links";

/** Both match what packages/guard really exports. */
export const GUARD_SNIPPET = `import { guardedSign } from '@proofmark/guard'

// checks first, then opens the wallet
const signed = await guardedSign(xdr, {
  network: 'testnet',
  apiBase: PROOFMARK_API,
  sign: (xdr) => wallet.sign(xdr),
  onWarning: (result) => showGuard(result),
})`;

export const GUARD_EXAMPLE = `import { guardedSign, NotSignedError } from '@proofmark/guard'

try {
  const signed = await guardedSign(unsignedXdr, {
    network: 'testnet', // or 'mainnet'
    apiBase: '${API_BASE}',
    sign: (xdr) => wallet.signTransaction(xdr),
    // Runs when a contract can't prove its code. Return true to sign anyway.
    onWarning: (result) => askThePerson(result.summary, result.contracts),
  })
} catch (error) {
  if (error instanceof NotSignedError) return // the person said no
  throw error // the check didn't finish, so nothing was signed
}`;

export const REQUIRE_LEVEL_SNIPPET = `// inside your own contract, before you call someone else's
let Some(Executable::Wasm(code)) = vault.executable() else {
    return Err(Error::NotVerified);
};

// stops the transaction if the code the vault runs now isn't verified
verdicts::Client::new(&env, &verdicts_id)
    .require_level(&code, &verifier, &verdicts::Level::Attested);`;
