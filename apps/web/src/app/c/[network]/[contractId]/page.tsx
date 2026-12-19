import type { Metadata } from "next";
import { ContractPageClient } from "./ContractPageClient";

type Props = { params: Promise<{ network: string; contractId: string }> };

function shortId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 8)}…${id.slice(-6)}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { contractId } = await params;
  return {
    title: `Proofmark: ${shortId(contractId)}`,
    description: "Verification verdict and proof for a Stellar contract.",
  };
}

export default function ContractPage() {
  return <ContractPageClient />;
}
