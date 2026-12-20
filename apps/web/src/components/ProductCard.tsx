import Link from "next/link";
import type { ReactNode } from "react";

/** A slice of real UI in the hero strip. The whole card is one link, so nothing inside it is a dead control. */
export function ProductCard({ title, text, href, children }: { title: string; text: string; href: string; children: ReactNode }) {
  return (
    <article className="pm-pcard">
      <h3><Link className="cover-link" href={href}>{title}</Link></h3>
      <p>{text}</p>
      <div className="pm-pcard__ui">{children}</div>
    </article>
  );
}

export function UiRow({ label, children, mono }: { label: ReactNode; children: ReactNode; mono?: boolean }) {
  return (
    <div className="pm-row">
      <span className={mono ? "pm-row__v" : undefined}>{label}</span>
      {children}
    </div>
  );
}
