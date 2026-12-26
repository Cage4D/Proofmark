import type { Metadata } from "next";
import { NeedsJavaScript } from "@/components/NeedsJavaScript";
import { API_BASE } from "@/lib/links";

export const metadata: Metadata = { title: "try the demo", description: "Try the before-you-sign check on a demo Stellar app. No wallet, no account." };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="wrap">
        <NeedsJavaScript>The demo makes a test account in your browser and signs there. The contracts it uses are listed at <a href={`${API_BASE}/v1/demo/config`}>/v1/demo/config</a>.</NeedsJavaScript>
      </div>
      {children}
    </>
  );
}
