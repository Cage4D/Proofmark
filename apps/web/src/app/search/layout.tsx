import type { Metadata } from "next";

export const metadata: Metadata = { title: "search", description: "Look up a Stellar contract by Registry name, contract ID or code fingerprint." };

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
