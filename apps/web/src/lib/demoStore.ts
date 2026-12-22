"use client";

import { Keypair } from "@stellar/stellar-sdk";
import { create } from "zustand";
import type { DemoConfig } from "@proofmark/shared";
import { SetupError, setUpAccount, type Balances, type SetupStep } from "./demo";

export type LogEntry = { id: number; message: string; txHash?: string };

/** How the last deposit into each vault ended. It decides what the page points to next. */
export type Outcomes = Partial<Record<"real" | "copycat", "stopped" | "deposited">>;

type DemoState = {
  status: "idle" | "setting-up" | "ready" | "failed";
  step: SetupStep;
  error?: string;
  address?: string;
  /** Throwaway testnet key. Lives in this tab only. */
  secret?: string;
  balances: Balances;
  log: LogEntry[];
  outcomes: Outcomes;
  setUp: (config: DemoConfig) => Promise<void>;
  reset: (config: DemoConfig) => Promise<void>;
  addLog: (message: string, txHash?: string) => void;
  setOutcome: (vault: keyof Outcomes, outcome: "stopped" | "deposited") => void;
};

const KEY = "proofmark.demo.secret";
const EMPTY: Balances = { usdc: null, xlm: null };

/** Storage can be blocked (private windows); the key then lives in memory until the tab closes. */
function storedKeypair(): Keypair {
  try {
    const secret = sessionStorage.getItem(KEY);
    if (secret) return Keypair.fromSecret(secret);
  } catch { /* fall through to a new key */ }
  const keypair = Keypair.random();
  try { sessionStorage.setItem(KEY, keypair.secret()); } catch { /* memory only */ }
  return keypair;
}

export const useDemoStore = create<DemoState>((set, get) => ({
  status: "idle",
  step: "creating",
  balances: EMPTY,
  log: [],
  outcomes: {},

  async setUp(config) {
    if (get().status === "setting-up" || get().status === "ready") return;
    set({ status: "setting-up", step: "creating", error: undefined });
    const { secret } = get();
    const keypair = secret ? Keypair.fromSecret(secret) : storedKeypair();
    set({ address: keypair.publicKey(), secret: keypair.secret() });
    try {
      const balances = await setUpAccount(config, keypair, (step) => set({ step }));
      set({ status: "ready", balances });
    } catch (error) {
      set({ status: "failed", error: error instanceof SetupError ? error.message : "Something went wrong. Try again." });
    }
  },

  async reset(config) {
    if (get().status === "setting-up") return;
    try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ }
    set({ status: "idle", address: undefined, secret: undefined, balances: EMPTY, log: [], outcomes: {} });
    await get().setUp(config);
  },

  addLog(message, txHash) {
    set(({ log }) => ({ log: [{ id: (log[0]?.id ?? 0) + 1, message, txHash }, ...log].slice(0, 5) }));
  },

  setOutcome(vault, outcome) {
    set(({ outcomes }) => ({ outcomes: { ...outcomes, [vault]: outcome } }));
  },
}));
