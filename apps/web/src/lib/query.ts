export const INVALID_QUERY = "That doesn't look like a Registry name, contract ID or code fingerprint.";

/** A Registry name rather than an address or fingerprint. The API only reads the testnet Registry. */
export const isRegistryName = (q: string) => !/^(C[A-Z2-7]{55}|[0-9a-f]{64})$/.test(q);

/** Same rules as BACKEND_SPEC §6: contract ID, 64-hex code fingerprint, or Registry name. */
export function parseQuery(input: string): string | null {
  const q = input.trim();
  if (/^C[A-Z2-7]{55}$/.test(q)) return q;
  if (/^[0-9a-fA-F]{64}$/.test(q)) return q.toLowerCase();
  const name = q.toLowerCase();
  return /^[a-z0-9_/-]{1,64}$/.test(name) ? name : null;
}
