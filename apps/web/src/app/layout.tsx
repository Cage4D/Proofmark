import type { Metadata, Viewport } from "next";
import "../../../../docs/design-system/tokens.css";
import "../../../../docs/design-system/components/bundle.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";

const description =
  "Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.";

export const metadata: Metadata = {
  title: { default: "Proofmark: know what you're signing", template: "Proofmark: %s" },
  description,
  openGraph: { title: "Proofmark", description, type: "website" },
  twitter: { card: "summary", title: "Proofmark", description },
};

export const viewport: Viewport = { colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="pm-root">
        <Providers>
          <a className="skip" href="#content">Skip to content</a>
          <Nav />
          <KeyboardShortcuts />
          <div id="content" tabIndex={-1}>{children}</div>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
