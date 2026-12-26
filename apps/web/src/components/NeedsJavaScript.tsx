import type { ReactNode } from "react";

/** For pages that only make sense with live data. Says so, and where the same answer is as plain JSON. */
export function NeedsJavaScript({ children }: { children: ReactNode }) {
  return <noscript><p className="no-js">This page reads live data, so it needs JavaScript. {children}</p></noscript>;
}
