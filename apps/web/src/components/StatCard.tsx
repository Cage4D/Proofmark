import type { ReactNode } from "react";

export function StatCard({ source, sample, value, of, children }: {
  source: string;
  /** Until the API supplies the number, the header says so. */
  sample?: boolean;
  value: number;
  of?: number;
  children: ReactNode;
}) {
  const format = new Intl.NumberFormat("en");
  return (
    <div className="pm-stat">
      <div className="pm-stat__hd"><span>{source}</span>{sample && <span>Sample figures</span>}</div>
      <div className="pm-stat__bd">
        <div className="pm-stat__n">{format.format(value)}{of !== undefined && <small> of {format.format(of)}</small>}</div>
        {children}
      </div>
    </div>
  );
}
