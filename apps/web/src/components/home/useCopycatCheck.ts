"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { GapCheck } from "../GapChip";
import { api } from "@/lib/api";
import { DEMO_COPYCAT_ID } from "@/lib/links";
import { currentVerdict, isRunning } from "@/lib/proof";

/** Long enough to read "Checking…" when the answer comes back at once. */
const MIN_CHECK_MS = 700;

/** Looks up the copycat vault's current verdict. Nothing is asked for until `run` is called. */
export function useCopycatCheck(): { check: GapCheck; run: () => void } {
  const [asked, setAsked] = useState(false);
  const [running, setRunning] = useState(false);
  const busy = useRef(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["contract", "testnet", DEMO_COPYCAT_ID],
    queryFn: () => api.getContract("testnet", DEMO_COPYCAT_ID),
    enabled: asked,
    refetchInterval: ({ state }) => (state.status !== "error" && state.data?.checks.some(isRunning) ? 5000 : false),
  });

  async function run() {
    if (busy.current) return;
    busy.current = true;
    setAsked(true);
    setRunning(true);
    await Promise.all([refetch({ cancelRefetch: false }), new Promise((done) => setTimeout(done, MIN_CHECK_MS))]);
    busy.current = false;
    setRunning(false);
  }

  if (running) return { check: "CHECKING", run };
  if (isError) return { check: "FAILED", run };
  return { check: data ? currentVerdict(data.verdict.level, data.checks) : "CHECKING", run };
}
