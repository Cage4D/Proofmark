"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/Button";
import { StatusLine } from "@/components/Footer";
import { Message } from "@/components/Message";
import { api } from "@/lib/api";

export default function StatusPage() {
  const health = useQuery({ queryKey: ["health"], queryFn: api.health });
  return (
    <main className="wrap message-page">
      {health.isPending ? (
        <Message title="Status">Reading status…</Message>
      ) : health.isError ? (
        <Message title="Proofmark isn't answering." action={<Button variant="primary" onClick={() => health.refetch()}>Retry</Button>}>
          Recent checks and lookups won&apos;t load until it is back. Try again in a minute.
        </Message>
      ) : (
        <Message title="Status" action={<StatusLine ok={health.data.ok} />}>
          {health.data.ok ? "Lookups, checks and the Guard are working." : "Lookups work, but new checks may take longer than usual."}
        </Message>
      )}
    </main>
  );
}
