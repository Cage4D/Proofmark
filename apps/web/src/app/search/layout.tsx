import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Proofmark: Search",
  description: "Look up a Stellar contract by name, contract ID, or code fingerprint.",
};

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
