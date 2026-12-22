"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export const useDemoConfig = () =>
  useQuery({ queryKey: ["demo-config"], queryFn: api.getDemoConfig, staleTime: 5 * 60_000 });

export const useStats = () =>
  useQuery({ queryKey: ["stats"], queryFn: api.getStats, refetchInterval: 60_000 });

export const useActivity = (limit: number) =>
  useQuery({ queryKey: ["activity", limit], queryFn: () => api.getActivity(limit), refetchInterval: 15_000 });
