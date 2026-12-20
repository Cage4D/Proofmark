import type { Metadata } from "next";

export const metadata: Metadata = { title: "try the demo", description: "Try the before-you-sign check on a demo Stellar app. No wallet, no account." };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
