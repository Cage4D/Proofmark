import type { Metadata } from "next";
import { ContractSearch } from "@/components/ContractSearch";
import { Hands } from "@/components/Hands";

export const metadata: Metadata = { title: "page not found" };

export default function NotFound() {
  return (
    <main className="lost">
      <Hands part="code" />
      <div className="wrap message">
        <h1>This page doesn&apos;t exist.</h1>
        <p>Search for a contract instead.</p>
        <div className="message-search"><ContractSearch /></div>
      </div>
    </main>
  );
}
