import type { Metadata } from "next";
import { Gallery } from "./Gallery";

export const metadata: Metadata = { title: "components", robots: { index: false } };

export default function DevUiPage() {
  return <Gallery />;
}
