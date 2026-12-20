"use client";

import dynamic from "next/dynamic";

/** Sample rows use times relative to now, so the gallery only renders in the browser. */
export const GalleryClient = dynamic(() => import("./Gallery").then((m) => m.Gallery), { ssr: false });
