"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { inspectTransaction } from "@proofmark/guard";
import type { DemoConfig, GuardResult } from "@proofmark/shared";
import type { GuardState } from "@/components/GuardDialog";
import { notify } from "@/components/Toast";
import { api, ApiError, wakeServer } from "@/lib/api";
import { buildDeposit, signLocally, submit } from "@/lib/demo";
import { API_BASE } from "@/lib/links";

export type DemoVaultId = "real" | "copycat";

export const DEMO_VAULTS: { id: DemoVaultId; title: string; note: string }[] = [
  { id: "copycat", title: "Orbit Vault (copycat, for the demo)", note: "It looks the same, but its code keeps 1% of every deposit." },
  { id: "real", title: "Orbit Vault", note: "The real one. Your whole deposit stays yours." },
];

export type PendingDeposit = {
  vault: DemoVaultId;
  guard: GuardState;
  xdr?: string;
  inspectionId?: string;
};

function findVaultTitle(vault: DemoVaultId): string {
  return DEMO_VAULTS.find((v) => v.id === vault)!.title;
}

function toGuardState(result: GuardResult, config: DemoConfig, account: string): GuardState {
  const names = new Map([
    [config.contracts.real.contractId, "Orbit Vault"],
    [config.contracts.copycat.contractId, "Orbit Vault (copycat, for the demo)"],
    [config.contracts.usdc.contractId, "Demo USDC"],
  ]);
  return {
    status: "ready",
    decision: result.decision,
    summary: result.summary,
    moves: result.moves,
    unexpected: result.unexpected,
    account,
    contracts: result.contracts.map((c) => ({ ...c, name: names.get(c.contractId) ?? "Unnamed contract" })),
  };
}

/** Errors we raise are already plain. Anything the browser or the Stellar SDK throws is not, so it gets our words. */
function formatDemoError(error: unknown): string {
  if (error instanceof TypeError || !(error instanceof Error) || !error.message || (error as { isAxiosError?: boolean }).isAxiosError) {
    return "Stellar testnet isn't answering right now. Try again in a minute.";
  }
  return error.message;
}

export function useDemoDeposit({
  config,
  address,
  wallet,
  secret,
  addLog,
  setOutcome,
}: {
  config: DemoConfig;
  address?: string;
  wallet: string | null;
  secret?: string;
  addLog: (message: string, txHash?: string) => void;
  setOutcome: (vault: DemoVaultId, outcome: "stopped" | "deposited") => void;
}) {
  const queryClient = useQueryClient();
  const [deposit, setDeposit] = useState<PendingDeposit | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [signing, setSigning] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<DemoVaultId, string>>>({});
  // Closing the Guard (or retrying) makes any answer still on its way stale.
  const attempt = useRef(0);

  async function inspect(vault: DemoVaultId) {
    if (!address) return;
    const mine = ++attempt.current;
    setAcknowledged(false);
    setErrors({});
    setDeposit({ vault, guard: { status: "checking" } });
    try {
      const xdr = await buildDeposit(config, config.contracts[vault].contractId, address);
      // The page may have been open long enough for the server to fall asleep again.
      await wakeServer();
      const result = await inspectTransaction(xdr, {
        network: "testnet",
        apiBase: API_BASE,
        sourceAccount: address,
        demoLabel: vault,
      });
      if (mine === attempt.current) {
        setDeposit({ vault, xdr, inspectionId: result.inspectionId, guard: toGuardState(result, config, address) });
      }
    } catch (error) {
      if (mine === attempt.current) {
        setDeposit({ vault, guard: { status: "failed", message: formatDemoError(error) } });
      }
    }
  }

  function close() {
    attempt.current++;
    if (deposit?.guard.status === "ready") {
      notify("Not signed. Nothing left your account.");
      setOutcome(deposit.vault, "stopped");
      addLog(`Not signed: deposit into ${findVaultTitle(deposit.vault)}`);
    }
    setDeposit(null);
  }

  async function sign() {
    if (!deposit?.xdr || deposit.guard.status !== "ready" || deposit.guard.decision === "BLOCK") return;
    if (deposit.guard.decision === "WARN" && !acknowledged) return;
    const { vault, xdr, inspectionId } = deposit;
    const title = findVaultTitle(vault);
    setSigning(true);
    try {
      const signed = wallet
        ? await (await import("@/lib/wallet")).signWithWallet(xdr, wallet)
        : signLocally(xdr, secret!);
      const { hash, confirmed } = await submit(config, signed);
      if (confirmed) {
        notify("Deposited 10 USDC", hash);
        setOutcome(vault, "deposited");
        addLog(`Deposited 10 USDC into ${title}`, hash);
      } else {
        notify("Sent, but testnet hasn't confirmed it yet.", hash);
        addLog(`Sent 10 USDC to ${title}, not confirmed yet`, hash);
      }
      // Only the activity feed needs this, so a failure must not look like a failed deposit.
      if (inspectionId) void reportDeposit(inspectionId, hash);
    } catch (error) {
      setErrors({ [vault]: formatDemoError(error) });
      addLog(`Deposit into ${title} didn't go through`);
    } finally {
      setSigning(false);
      setDeposit(null);
      void queryClient.invalidateQueries({ queryKey: ["demo-balances"] });
    }
  }

  return { deposit, acknowledged, setAcknowledged, signing, errors, inspect, close, sign };
}

/** The API looks the transaction up on Stellar itself, and its server can be a few seconds behind ours. */
async function reportDeposit(inspectionId: string, hash: string) {
  for (const wait of [0, 4000, 10_000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      await api.markGuardSubmitted(inspectionId, hash);
      return;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) return;
    }
  }
}
