import type { Metadata } from "next";

export const metadata: Metadata = { title: "status", description: "Whether Proofmark's lookups and checks are working right now." };

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
