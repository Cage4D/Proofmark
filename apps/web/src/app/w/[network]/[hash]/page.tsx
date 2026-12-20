import type { Metadata } from "next";
import { WasmPageClient } from "./WasmPageClient";

export const metadata: Metadata = {
  title: "Code fingerprint · Proofmark",
  description: "Verification details for a Stellar code fingerprint.",
};

export default function WasmPage() {
  return <WasmPageClient />;
}
