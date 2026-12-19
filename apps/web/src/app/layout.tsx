import type { Metadata } from "next";
import { DM_Sans, DM_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { LenisProvider } from "@/components/LenisProvider";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-sans",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Proofmark",
  description:
    "Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.",
  openGraph: {
    title: "Proofmark",
    description:
      "Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Proofmark",
    description:
      "Anyone about to use a Stellar app can see, before signing, whether the contract's code matches its published source.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${dmMono.variable}`}>
      <body>
        <Providers>
          <LenisProvider>
            <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
              <Nav />
              <KeyboardShortcuts />
              <div style={{ flex: 1 }}>{children}</div>
              <Footer />
            </div>
          </LenisProvider>
        </Providers>
      </body>
    </html>
  );
}
