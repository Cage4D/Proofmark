import "./check.css";
import type { Metadata } from "next";
import { NeedsJavaScript } from "@/components/NeedsJavaScript";
import { API_BASE } from "@/lib/links";
import { CheckForm } from "./CheckForm";

export const metadata: Metadata = {
  title: "check a transaction",
  description: "Paste any unsigned Stellar transaction and see whether every contract it touches can prove its code.",
};

export default function CheckPage() {
  return (
    <main className="wrap check-page">
      <div className="check-head">
        <h1>Check any transaction</h1>
        <p>Paste a transaction you haven&apos;t signed yet. You&apos;ll see every contract it touches, whether each one can prove its code, and what the transaction moves.</p>
      </div>
      <NeedsJavaScript>
        To check a transaction without it, send <code>{`{"unsignedTxXdr": "…", "network": "testnet"}`}</code> to <code>{API_BASE}/v1/guard/inspect</code>.
      </NeedsJavaScript>
      <CheckForm />
    </main>
  );
}
