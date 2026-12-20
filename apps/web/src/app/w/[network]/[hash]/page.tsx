import type { Metadata } from "next";
import { WasmPageClient } from "./WasmPageClient";

export const metadata: Metadata = { title: "code fingerprint", description: "Every contract on Stellar testnet running the same code, and its verdict." };

export default async function WasmPage({ params }: { params: Promise<{ network: string; hash: string }> }) {
  return <WasmPageClient {...await params} />;
}
