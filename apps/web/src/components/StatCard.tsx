import type { ReactNode } from "react";

export function StatCard({ source, value, of, children }: {
  source: string;
  value: number;
  of?: number;
  children: ReactNode;
}) {
  const format = new Intl.NumberFormat("en");
  return (
    <div className="pm-stat">
      <div className="pm-stat__hd"><span>{source}</span></div>
      <div className="pm-stat__bd">
        <div className="pm-stat__n">{format.format(value)}{of !== undefined && <small> of {format.format(of)}</small>}</div>
        {children}
      </div>
    </div>
  );
}
