"use client";

type WalletNetwork = "Public Global Stellar Network ; September 2015" | "Test SDF Network ; September 2015";

type Kit = {
  openModal(params: { onWalletSelected: (option: { id: string }) => void | Promise<void>; onClosed?: (err?: unknown) => void; modalTitle?: string }): Promise<void>;
  setWallet(id: string): void;
  getAddress(): Promise<{ address: string }>;
  signTransaction(xdr: string, opts: { address?: string; networkPassphrase?: string }): Promise<{ signedTxXdr: string }>;
};

let kit: Kit | null = null;

async function getWalletKit(): Promise<Kit> {
  if (kit) return kit;
  const mod = await import(/* webpackIgnore: true */ "@creit.tech/stellar-wallets-kit");
  const StellarWalletsKit = (mod as any).StellarWalletsKit;
  const WalletNetworkEnum = (mod as any).WalletNetwork;
  const allowAllModules = (mod as any).allowAllModules;
  kit = new StellarWalletsKit({
    network: WalletNetworkEnum.TESTNET as WalletNetwork,
    modules: allowAllModules(),
  }) as Kit;
  return kit;
}

export async function connectWallet(): Promise<string> {
  const k = await getWalletKit();
  return new Promise((resolve, reject) => {
    k.openModal({
      onWalletSelected: async (option) => {
        try {
          k.setWallet(option.id);
          const { address } = await k.getAddress();
          resolve(address);
        } catch (e) {
          reject(e);
        }
      },
      onClosed: () => reject(new Error("Wallet connection closed.")),
      modalTitle: "Connect a Stellar wallet",
    });
  });
}

export async function signWithWallet(xdr: string, address: string): Promise<string> {
  const k = await getWalletKit();
  const { signedTxXdr } = await k.signTransaction(xdr, {
    address,
    networkPassphrase: "Test SDF Network ; September 2015",
  });
  return signedTxXdr;
}
