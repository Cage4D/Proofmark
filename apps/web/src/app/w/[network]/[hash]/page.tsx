import type { Metadata } from "next";
import { WasmPageClient } from "./WasmPageClient";

export const metadata: Metadata = { title: "code fingerprint", description: "The contracts we've checked that run this code, and its verdict." };

export default async function WasmPage({ params }: { params: Promise<{ network: string; hash: string }> }) {
  return <WasmPageClient {...await params} />;
}
