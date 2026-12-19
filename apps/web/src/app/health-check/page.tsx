"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export default function HealthCheckPage() {
  const q = useQuery({
    queryKey: ["health"],
    queryFn: () => api.health(),
  });

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "var(--space-10) var(--space-6)", display: "grid", gap: "var(--space-4)" }}>
      <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Health check</h1>
      <p style={{ color: "var(--color-text-muted)", margin: 0 }}>
        This page proves the web app makes a real HTTP call to the API mock.
      </p>
      {q.isLoading && <p style={{ color: "var(--color-text-muted)" }}>Loading…</p>}
      {q.isError && (
        <div className="card" style={{ padding: "var(--space-5)" }}>
          <p style={{ color: "var(--color-danger)", margin: 0 }}>Error: {(q.error as Error).message}</p>
        </div>
      )}
      {q.data && (
        <div className="card" style={{ padding: "var(--space-5)", display: "grid", gap: "8px" }}>
          <p style={{ margin: 0 }}><span className="muted">ok:</span> {String(q.data.ok)}</p>
          <p style={{ margin: 0 }}><span className="muted">network:</span> {q.data.network}</p>
          <p style={{ margin: 0 }}><span className="muted">time:</span> <span className="mono">{q.data.time}</span></p>
        </div>
      )}
    </main>
  );
}
