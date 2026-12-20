declare module "@creit.tech/stellar-wallets-kit" {
  export enum WalletNetwork {
    PUBLIC = "Public Global Stellar Network ; September 2015",
    TESTNET = "Test SDF Network ; September 2015",
  }
  export interface ISupportedWallet { id: string; name: string; }
  export class StellarWalletsKit {
    constructor(opts: { network: WalletNetwork; selectedWalletId?: string; modules: unknown[] });
    openModal(params: { onWalletSelected: (option: ISupportedWallet) => void | Promise<void>; onClosed?: (err?: unknown) => void; modalTitle?: string }): Promise<void>;
    setWallet(id: string): void;
    getAddress(): Promise<{ address: string }>;
    signTransaction(xdr: string, opts: { address?: string; networkPassphrase?: string }): Promise<{ signedTxXdr: string }>;
  }
  export function allowAllModules(): unknown[];
}
