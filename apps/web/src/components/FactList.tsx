import type { ReactNode } from "react";

export type FactItem = { label: string; value: ReactNode };

export function FactList({ items }: { items: FactItem[] }) {
  return (
    <dl style={{ margin: 0, display: "grid", gap: "var(--space-4)" }}>
      {items.map((item) => (
        <div key={item.label} style={{ display: "grid", gap: "4px" }}>
          <dt style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>{item.label}</dt>
          <dd style={{ margin: 0, fontSize: "var(--text-base)", color: "var(--color-text)", minWidth: 0 }}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
