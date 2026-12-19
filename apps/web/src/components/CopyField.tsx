"use client";

import { useState } from "react";
import { Copy, Check } from "@phosphor-icons/react";

export function CopyField({ value, display, label = "value" }: { value: string; display?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)", minWidth: 0 }}>
      <span className="mono" style={{ fontSize: "var(--text-sm)", color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {display ?? value}
      </span>
      <button
        type="button"
        className="btn btn-ghost"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          await navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        style={{ minHeight: 32, minWidth: 32, padding: 6 }}
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span style={{ fontSize: "var(--text-xs)" }}>{copied ? "Copied" : "Copy"}</span>
      </button>
    </span>
  );
}
