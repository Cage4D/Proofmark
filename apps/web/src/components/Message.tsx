import type { ReactNode } from "react";

/** One empty, not-found or error message: what happened, what to do, and at most one action. */
export function Message({ title, children, action, level: Heading = "h1" }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  level?: "h1" | "h2";
}) {
  return (
    <div className="message" role="status">
      <Heading>{title}</Heading>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
