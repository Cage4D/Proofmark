"use client";

import { useQuery, type Query } from "@tanstack/react-query";
import { api } from "./api";
import { readVerdictRecord } from "./verdictRecord";

/** Polling stops on an error with nothing to show. Otherwise the message and its Retry would blink back to loading. */
const poll = (ms: number) => ({ state }: Pick<Query, "state">) => (state.status === "error" && !state.data ? false : ms);

export const useHealth = () =>
  useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 60_000 });

export const useVerdictRecord = (codeHash: string, enabled: boolean) =>
  useQuery({ queryKey: ["verdict-record", codeHash], queryFn: () => readVerdictRecord(codeHash), enabled, staleTime: 60_000 });

export const useDemoConfig = () =>
  useQuery({ queryKey: ["demo-config"], queryFn: api.getDemoConfig, staleTime: 5 * 60_000 });

export const useStats = () =>
  useQuery({ queryKey: ["stats"], queryFn: api.getStats, refetchInterval: poll(60_000) });

export const useActivity = (limit: number) =>
  useQuery({ queryKey: ["activity", limit], queryFn: () => api.getActivity(limit), refetchInterval: poll(15_000) });
