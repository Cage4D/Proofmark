import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SkipLink } from "@/components/SkipLink";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Toaster } from "@/components/Toast";
import { SITE_ORIGIN } from "@/lib/links";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";

const description =
  "Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: "Proofmark: know what you're signing", template: "Proofmark: %s" },
  description,
  openGraph: { title: "Proofmark", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Proofmark", description },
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
          <SkipLink />
          <Nav />
          <KeyboardShortcuts />
          <SmoothScroll />
          <div id="content" tabIndex={-1}>{children}</div>
          <Footer />
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
