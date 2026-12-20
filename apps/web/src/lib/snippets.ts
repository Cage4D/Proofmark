/** Matches what packages/guard really exports. */
export const GUARD_SNIPPET = `// before you ask the wallet to sign
import { inspectTransaction } from '@proofmark/guard'

const result = await inspectTransaction(xdr, {
  network: 'testnet',
  apiBase: PROOFMARK_API,
})

if (result.decision !== 'OK') {
  showGuard(result.contracts)  // lists each contract and its proof
}`;
