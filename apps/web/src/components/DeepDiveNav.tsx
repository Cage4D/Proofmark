"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Sticky list that marks the panel currently in view. */
export function DeepDiveNav({ items, label }: { items: { id: string; label: string }[]; label: string }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    // A thin band a third of the way down the screen decides which panel is being read.
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-33% 0px -66% 0px" },
    );
    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav className="pm-sidenav" aria-label={label}>
      {items.map((item) => (
        <Link key={item.id} href={`#${item.id}`} aria-current={active === item.id ? "true" : undefined}>{item.label}</Link>
      ))}
    </nav>
  );
}

export function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="steps">
      {steps.map((text, i) => <li key={text} className="pm-step"><span>{i + 1}</span>{text}</li>)}
    </ol>
  );
}
