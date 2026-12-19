"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";

type Example = { label: string; q: string };

export function SearchBox({
  defaultValue = "",
  placeholder = "Registry name, contract ID or code fingerprint",
  examples,
  error,
  onSubmit,
}: {
  defaultValue?: string;
  placeholder?: string;
  examples?: Example[];
  error?: string;
  onSubmit?: (q: string) => void;
}) {
  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <form
        role="search"
        aria-label="Search contracts"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q")?.toString().trim() ?? "";
          onSubmit?.(q);
        }}
        style={{ display: "flex", gap: "var(--space-2)", alignItems: "stretch" }}
      >
        <label style={{ position: "relative", flex: 1 }}>
          <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--color-text-muted)", display: "flex" }}>
            <MagnifyingGlass size={18} aria-hidden="true" />
          </span>
          <input
            name="q"
            defaultValue={defaultValue}
            placeholder={placeholder}
            aria-label="Search contracts"
            style={{
              width: "100%",
              minHeight: 48,
              padding: "12px 14px 12px 42px",
              borderRadius: "var(--radius-md)",
              border: `1px solid ${error ? "var(--color-danger)" : "var(--color-border-strong)"}`,
              background: "var(--color-bg-subtle)",
              color: "var(--color-text)",
              fontSize: "var(--text-base)",
              outline: "none",
            }}
          />
        </label>
        <button type="submit" className="btn btn-primary" style={{ minHeight: 48, paddingInline: 20 }}>
          Search
        </button>
      </form>
      {error && <p style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
      {examples && examples.length > 0 && (
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Try</span>
          {examples.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => onSubmit?.(ex.q)}
              style={{
                padding: "6px 12px",
                borderRadius: "var(--radius-pill)",
                border: "1px solid var(--color-border)",
                background: "transparent",
                color: "var(--color-text-muted)",
                fontSize: "var(--text-sm)",
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
