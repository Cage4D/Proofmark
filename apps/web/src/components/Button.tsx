import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

type ButtonLook = {
  /** primary is the one main action; accent is only for "Don't sign"; ghost is the risky or dismissive choice. */
  variant?: "primary" | "outline" | "accent" | "ghost";
  small?: boolean;
  square?: boolean;
  block?: boolean;
  children: ReactNode;
};

function look({ variant = "outline", small, square, block }: Omit<ButtonLook, "children">) {
  return [
    "pm-btn",
    `pm-btn--${variant}`,
    small && "pm-btn--s",
    square && "pm-btn--square",
    block && "pm-btn--block",
  ].filter(Boolean).join(" ");
}

export function Button({
  variant, small, square, block, children, ref, ...rest
}: ButtonLook & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & { ref?: Ref<HTMLButtonElement> }) {
  return (
    <button type="button" {...rest} ref={ref} className={look({ variant, small, square, block })}>
      {children}
    </button>
  );
}

export function ButtonLink({ href, variant, small, square, block, children }: ButtonLook & { href: string }) {
  return <Link href={href} className={look({ variant, small, square, block })}>{children}</Link>;
}

/** A button inside an illustration of the product. Never focusable, never does anything; its card is the link. */
export function ButtonStill({ variant, small, square, block, children }: ButtonLook) {
  return <span className={look({ variant, small, square, block })}>{children}</span>;
}
