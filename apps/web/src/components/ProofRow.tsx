"use client";

import { useState } from "react";
import { CaretDown, CaretRight } from "@phosphor-icons/react";

export type CheckMethod = "META_PARSE" | "SEP55_ATTESTATION" | "SEP58_REBUILD" | "STELLAR_EXPERT";
export type CheckStatus = "QUEUED" | "RUNNING" | "PASSED" | "FAILED" | "NOT_APPLICABLE" | "ERROR";

const methodLabel: Record<CheckMethod, string> = {
  META_PARSE: "Code metadata",
  SEP58_REBUILD: "Rebuilt from source",
  SEP55_ATTESTATION: "Built by GitHub",
  STELLAR_EXPERT: "Listed on Stellar Expert",
};

function statusLabel(method: CheckMethod, status: CheckStatus) {
  if (method === "SEP58_REBUILD") {
    return { QUEUED: "Queued", RUNNING: "Rebuilding…", PASSED: "Matched", FAILED: "Didn't match", NOT_APPLICABLE: "No rebuild info", ERROR: "Couldn't finish" }[status];
  }
  if (method === "SEP55_ATTESTATION") {
    return { QUEUED: "Queued", RUNNING: "Checking…", PASSED: "Signed record found", FAILED: "Record doesn't match", NOT_APPLICABLE: "No record", ERROR: "Couldn't finish" }[status];
  }
  return { QUEUED: "Queued", RUNNING: "Running…", PASSED: "Passed", FAILED: "Failed", NOT_APPLICABLE: "Not applicable", ERROR: "Error" }[status];
}

function statusColor(status: CheckStatus) {
  if (status === "PASSED") return "var(--color-verified)";
  if (status === "FAILED") return "var(--color-danger)";
  if (status === "RUNNING" || status === "QUEUED") return "var(--color-info)";
  if (status === "ERROR") return "var(--color-warning)";
  return "var(--color-text-muted)";
}

export function ProofRow({
  method,
  status,
  summary,
  details,
}: {
  method: CheckMethod;
  status: CheckStatus;
  summary: string;
  details?: { label: string; value: string }[];
}) {
  const [open, setOpen] = useState(false);
  const color = statusColor(status);
  return (
    <div className="card" style={{ padding: "var(--space-5)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ display: "grid", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
            <span style={{ fontWeight: "var(--weight-medium)", fontSize: "var(--text-base)" }}>{methodLabel[method]}</span>
            <span style={{ fontSize: "var(--text-sm)", color, border: `1px solid ${color}`, padding: "3px 10px", borderRadius: "var(--radius-pill)", background: "transparent" }}>
              {statusLabel(method, status)}
            </span>
          </div>
          <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", lineHeight: "var(--leading-normal)" }}>{summary}</p>
        </div>
        {details && details.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            style={{ minHeight: 36, paddingInline: 8 }}
          >
            {open ? <CaretDown size={16} aria-hidden="true" /> : <CaretRight size={16} aria-hidden="true" />}
            <span>Show proof details</span>
          </button>
        )}
      </div>
      {open && details && (
        <div style={{ marginTop: "var(--space-4)", paddingTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", display: "grid", gap: "var(--space-2)" }}>
          {details.map((d) => (
            <div key={d.label} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 180px) 1fr", gap: "var(--space-3)", fontSize: "var(--text-sm)" }}>
              <span style={{ color: "var(--color-text-muted)" }}>{d.label}</span>
              <span className="mono" style={{ color: "var(--color-text)", overflowWrap: "anywhere" }}>{d.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
