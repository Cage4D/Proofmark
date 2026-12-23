"use client";

import { Button } from "@/components/Button";
import { StatusLine } from "@/components/Footer";
import { Message } from "@/components/Message";
import { WaitNote } from "@/components/WaitNote";
import { useHealth } from "@/lib/queries";

export default function StatusPage() {
  const health = useHealth();
  return (
    <main className="wrap message-page">
      {health.isPending ? (
        <><Message title="Status">Reading status…</Message><WaitNote /></>
      ) : health.isError ? (
        <Message title="Proofmark isn't answering." action={<Button variant="primary" onClick={() => health.refetch()}>Retry</Button>}>
          Recent checks and lookups won&apos;t load until it is back. Try again in a minute.
        </Message>
      ) : (
        <Message title="Status" action={<StatusLine ok={health.data.ok} />}>
          {health.data.ok ? "The Proofmark API is answering. Each contract page shows how its own checks ended." : "Lookups work, but new checks may take longer than usual."}
        </Message>
      )}
    </main>
  );
}
