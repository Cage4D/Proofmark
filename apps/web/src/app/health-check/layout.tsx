import type { Metadata } from "next";

export const metadata: Metadata = { title: "status", description: "Whether the Proofmark API is answering right now." };

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
