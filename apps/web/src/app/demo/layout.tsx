import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Proofmark: Try the demo",
  description: "Try the before-you-sign check on a demo Stellar app.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
