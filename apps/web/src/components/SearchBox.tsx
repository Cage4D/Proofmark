"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Example = { label: string; q: string };

function looksObviouslyInvalid(q: string) {
  if (!q) return false;
  if (/\s/.test(q)) return true;
  if (q.length < 2) return true;
  if (!/^[a-zA-Z0-9._:-]+$/.test(q)) return true;
  return false;
}

export function SearchBox({
  id,
  defaultValue = "",
  placeholder = "Registry name, contract ID or code fingerprint",
  examples,
  error,
  onSubmit,
}: {
  id?: string;
  defaultValue?: string;
  placeholder?: string;
  examples?: Example[];
  error?: string;
  onSubmit?: (q: string) => void;
}) {
  const router = useRouter();
  const [localError, setLocalError] = useState<string | null>(null);

  function submit(q: string) {
    const value = q.trim();
    if (!value) return;
    if (looksObviouslyInvalid(value)) {
      setLocalError("That doesn't look like a Registry name, contract ID or code fingerprint.");
      return;
    }
    setLocalError(null);
    if (onSubmit) {
      onSubmit(value);
      return;
    }
    router.push(`/search?q=${encodeURIComponent(value)}`);
  }

  const shownError = error ?? localError;

  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <form
        role="search"
        aria-label="Search contracts"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q")?.toString() ?? "";
          submit(q);
        }}
        style={{ display: "flex", gap: "var(--space-2)", alignItems: "stretch" }}
      >
        <label style={{ position: "relative", flex: 1 }}>
          <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--color-text-muted)", display: "flex" }}>
            <MagnifyingGlass size={18} aria-hidden="true" />
          </span>
          <input
            id={id}
            name="q"
            defaultValue={defaultValue}
            placeholder={placeholder}
            aria-label="Search contracts"
            onChange={() => { if (localError) setLocalError(null); }}
            style={{
              width: "100%",
              minHeight: 48,
              padding: "12px 14px 12px 42px",
              borderRadius: "var(--radius-md)",
              border: `1px solid ${shownError ? "var(--color-danger)" : "var(--color-border-strong)"}`,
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
      {shownError && <p style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>{shownError}</p>}
      {examples && examples.length > 0 && (
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Try</span>
          {examples.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => submit(ex.q)}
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
