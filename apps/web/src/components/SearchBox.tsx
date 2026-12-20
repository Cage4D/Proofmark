"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { LookupResult } from "@proofmark/shared";

type Example = { label: string; q: string };

function looksObviouslyInvalid(q: string) {
  if (!q) return false;
  if (/\s/.test(q)) return true;
  if (q.length < 2) return true;
  if (!/^[a-zA-Z0-9._:-]+$/.test(q)) return true;
  return false;
}

function shortId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 8)}…${id.slice(-6)}`;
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
  const [value, setValue] = useState(defaultValue);
  const [localError, setLocalError] = useState<string | null>(null);
  const [debounced, setDebounced] = useState(defaultValue.trim());
  const [results, setResults] = useState<LookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const req = useRef(0);

  useEffect(() => { setValue(defaultValue); setDebounced(defaultValue.trim()); }, [defaultValue]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value.trim()), 300);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    const q = debounced;
    if (!q || looksObviouslyInvalid(q)) { setResults(null); setLoading(false); return; }
    let cancelled = false;
    const n = ++req.current;
    setLoading(true);
    api.lookup(q, "testnet")
      .then((r) => { if (!cancelled && n === req.current) { setResults(r); setOpen(true); } })
      .catch(() => { if (!cancelled && n === req.current) setResults(null); })
      .finally(() => { if (!cancelled && n === req.current) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced]);

  function go(q: string) {
    const v = q.trim();
    if (!v) return;
    if (looksObviouslyInvalid(v)) {
      setLocalError("That doesn't look like a Registry name, contract ID or code fingerprint.");
      return;
    }
    setLocalError(null);
    setOpen(false);
    if (onSubmit) { onSubmit(v); return; }
    router.push(`/search?q=${encodeURIComponent(v)}`);
  }

  const shownError = error ?? localError;
  const showPanel = open && !!debounced && !looksObviouslyInvalid(debounced) && (loading || results);

  return (
    <div style={{ display: "grid", gap: "var(--space-3)", position: "relative" }}>
      <form
        role="search"
        aria-label="Search contracts"
        onSubmit={(e) => { e.preventDefault(); go(value); }}
        style={{ display: "flex", gap: "var(--space-2)", alignItems: "stretch" }}
      >
        <label style={{ position: "relative", flex: 1 }}>
          <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--color-text-muted)", display: "flex" }}>
            <MagnifyingGlass size={18} aria-hidden="true" />
          </span>
          <input
            id={id}
            name="q"
            value={value}
            placeholder={placeholder}
            aria-label="Search contracts"
            autoComplete="off"
            onChange={(e) => { setValue(e.target.value); if (localError) setLocalError(null); setOpen(true); }}
            onFocus={() => { if (results) setOpen(true); }}
            onBlur={() => { setTimeout(() => setOpen(false), 120); }}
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
        <button type="submit" className="btn btn-primary" aria-label="Search" style={{ minHeight: 48, paddingInline: 16 }}>
          <MagnifyingGlass size={18} aria-hidden="true" />
        </button>
      </form>
      {showPanel && (
        <div className="card" style={{ position: "absolute", top: "52px", left: 0, right: 0, zIndex: 15, padding: "var(--space-2)", borderColor: "var(--color-border-strong)", background: "var(--color-surface-raised)" }}>
          {loading && <p style={{ margin: 0, padding: "10px 12px", color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Looking up…</p>}
          {!loading && results?.kind === "contract" && results.contractId && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { router.push(`/c/${results.network ?? "testnet"}/${results.contractId}`); setOpen(false); }} style={{ width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "var(--radius-sm)", background: "transparent", border: "none", color: "inherit", cursor: "pointer", display: "flex", justifyContent: "space-between", gap: "var(--space-3)" }}>
              <span style={{ fontSize: "var(--text-sm)" }}>{shortId(results.contractId)}</span>
              <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{shortId(results.contractId)}</span>
            </button>
          )}
          {!loading && results?.kind === "many" && (results.matches ?? []).map((m, i) => {
            const id = String((m as { contractId?: string }).contractId ?? "");
            const name = (m as { displayName?: string }).displayName;
            if (!id) return null;
            return (
              <button key={id + i} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { router.push(`/c/${results.network ?? "testnet"}/${id}`); setOpen(false); }} style={{ width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "var(--radius-sm)", background: "transparent", border: "none", color: "inherit", cursor: "pointer", display: "flex", justifyContent: "space-between", gap: "var(--space-3)" }}>
                <span style={{ fontSize: "var(--text-sm)" }}>{name ?? shortId(id)}</span>
                <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{shortId(id)}</span>
              </button>
            );
          })}
          {!loading && results?.kind === "not_found" && <p style={{ margin: 0, padding: "10px 12px", color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>No match on testnet.</p>}
          {!loading && results?.kind === "invalid" && <p style={{ margin: 0, padding: "10px 12px", color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>That doesn&apos;t look like a Registry name, contract ID or code fingerprint.</p>}
          {!loading && results?.kind === "wasm" && results.wasmHash && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { router.push(`/w/${results.network ?? "testnet"}/${results.wasmHash}`); setOpen(false); }} style={{ width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "var(--radius-sm)", background: "transparent", border: "none", color: "inherit", cursor: "pointer" }}>
              <span style={{ fontSize: "var(--text-sm)" }}>Code fingerprint found</span>
              <span className="muted" style={{ fontSize: "var(--text-xs)", display: "block" }}>{shortId(results.wasmHash)}</span>
            </button>
          )}
        </div>
      )}
      {shownError && <p style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", margin: 0 }}>{shownError}</p>}
      {examples && examples.length > 0 && (
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Try</span>
          {examples.map((ex) => (
            <button
              key={ex.q}
              type="button"
              onClick={() => { setValue(ex.q); go(ex.q); }}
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
