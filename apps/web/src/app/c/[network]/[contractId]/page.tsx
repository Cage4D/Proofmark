import type { Metadata } from "next";
import { ContractPageClient } from "./ContractPageClient";
import { shortId } from "@/lib/format";

type Props = { params: Promise<{ network: string; contractId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { contractId } = await params;
  return { title: shortId(contractId), description: "Whether this Stellar contract's code matches its published source, with the proof." };
}

export default async function ContractPage({ params }: Props) {
  return <ContractPageClient {...await params} />;
}
