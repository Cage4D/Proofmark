import type { Metadata } from "next";
import { ContractPageClient } from "./ContractPageClient";
import { NeedsJavaScript } from "@/components/NeedsJavaScript";
import { API_BASE } from "@/lib/links";
import { shortId } from "@/lib/format";

type Props = { params: Promise<{ network: string; contractId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { contractId } = await params;
  return { title: shortId(contractId), description: "Whether this Stellar contract's code matches its published source, with the proof." };
}

export default async function ContractPage({ params }: Props) {
  const { network, contractId } = await params;
  return (
    <>
      <div className="wrap">
        <NeedsJavaScript>The same answer as JSON: <a href={`${API_BASE}/v1/contracts/${network}/${contractId}`}>{shortId(contractId)}</a>.</NeedsJavaScript>
      </div>
      <ContractPageClient network={network} contractId={contractId} />
    </>
  );
}
