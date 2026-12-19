"use client";

import { create } from "zustand";

export type DemoStatus = "idle" | "setting-up" | "ready" | "failed";
export type DemoStep = "creating" | "friendbot" | "trustline" | "funding" | "done";

export type ActionLog = { id: string; message: string; txHash?: string; at: string };

type DemoState = {
  status: DemoStatus;
  step: DemoStep;
  errorStep?: string;
  publicKey?: string;
  secretKey?: string;
  usdcBalance: string;
  xlmBalance: string;
  vaultBalances: Record<string, string>;
  log: ActionLog[];
  set: (patch: Partial<DemoState>) => void;
  addLog: (entry: Omit<ActionLog, "id" | "at">) => void;
  reset: () => void;
};

const KEY = "proofmark.demo.keypair";

export function loadStoredKeypair(): { publicKey: string; secretKey: string } | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (typeof v?.publicKey === "string" && typeof v?.secretKey === "string") return v;
  } catch {
    // ignore
  }
  return null;
}

export function storeKeypair(kp: { publicKey: string; secretKey: string }) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(kp));
  } catch {
    // ignore
  }
}

export function clearStoredKeypair() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export const useDemoStore = create<DemoState>((set, get) => ({
  status: "idle",
  step: "creating",
  usdcBalance: "0.00",
  xlmBalance: "0.00",
  vaultBalances: {},
  log: [],
  set: (patch) => set(patch),
  addLog: (entry) =>
    set({ log: [{ id: Math.random().toString(36).slice(2), at: new Date().toISOString(), ...entry }, ...get().log].slice(0, 5) }),
  reset: () => {
    clearStoredKeypair();
    set({ status: "idle", step: "creating", errorStep: undefined, publicKey: undefined, secretKey: undefined, usdcBalance: "0.00", xlmBalance: "0.00", vaultBalances: {}, log: [] });
  },
}));
