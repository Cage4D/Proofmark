import type { Metadata } from "next";
import { GalleryClient } from "./GalleryClient";

export const metadata: Metadata = { title: "components", robots: { index: false } };

export default function DevUiPage() {
  return <GalleryClient />;
}
