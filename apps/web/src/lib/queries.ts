"use client";

import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "./api";

/** Retry from scratch, so the page goes back to its loading state instead of sitting on the error. */
export function useStartOver(queryKey: QueryKey) {
  const client = useQueryClient();
  return () => void client.resetQueries({ queryKey });
}

export const useHealth = () =>
  useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 60_000 });

export const useDemoConfig = () =>
  useQuery({ queryKey: ["demo-config"], queryFn: api.getDemoConfig, staleTime: 5 * 60_000 });

export const useStats = () =>
  useQuery({ queryKey: ["stats"], queryFn: api.getStats, refetchInterval: 60_000 });

export const useActivity = (limit: number) =>
  useQuery({ queryKey: ["activity", limit], queryFn: () => api.getActivity(limit), refetchInterval: 15_000 });
