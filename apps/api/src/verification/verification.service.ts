import { Injectable } from "@nestjs/common";
import { createHmac } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { GithubAttestationService } from "./github-attestation.service";
import { ApiError } from "../common/api-error";
import { env } from "../config";
import { isContractId, isWasmHash, normalizeHash, sha256Hex } from "../domain/hash";
import { parseContractMeta, parseMetaEntriesFromWasm } from "../domain/meta";
import { deriveLevel, guardDecision, levelLabel, levelReason, staleness } from "../domain/verdict";
import type { CheckMethod, CheckStatus, ContractDetail, Verdict } from "@proofmark/shared";

const STALE_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
    private readonly github: GithubAttestationService,
  ) {}

  async getContractDetail(network: "testnet" | "mainnet", id: string): Promise<ContractDetail> {
    const resolved = await this.resolveContract(network, id);
    return this.buildContractDetail(network, resolved.contractId);
  }

  async getWasmDetail(network: "testnet" | "mainnet", hash: string) {
    const wasmHash = normalizeHash(hash);
    if (!isWasmHash(wasmHash)) throw new ApiError(400, "BAD_REQUEST", "Invalid code hash.");
    const wasm = await this.ensureWasmRecord(network, wasmHash);
    const verdict = await this.currentVerdict(network, null, wasm.hash);
    const checks = await this.latestChecks(network, wasm.hash);
    const contracts = await this.prisma.contract.findMany({ where: { network, wasmHash: wasm.hash }, orderBy: { createdAt: "asc" } });
    return {
      wasm: this.toWasmInfo(wasm, verdict),
      verdict,
      checks: checks.map((c) => this.toCheck(c)),
      contracts: contracts.map((c) => this.toContractInfo(c)),
    };
  }

  async verifyContract(network: "testnet" | "mainnet", id: string) {
    const resolved = await this.resolveContract(network, id);
    const contract = await this.prisma.contract.findUniqueOrThrow({ where: { network_contractId: { network, contractId: resolved.contractId } } });
    if (!contract.wasmHash) {
      // built-in / no code
      const verdict = await this.storeBuiltInVerdict(network, contract.contractId);
      return { status: "complete" as const, contract: this.toContractInfo(contract), verdict };
    }

    const running = await this.prisma.checkRun.findFirst({
      where: { network, wasmHash: contract.wasmHash, status: { in: ["QUEUED", "RUNNING"] } },
    });
    if (running) {
      const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
      return { status: running.status === "QUEUED" ? ("queued" as const) : ("running" as const), contract: this.toContractInfo(contract), verdict };
    }

    const lastRebuild = await this.prisma.checkRun.findFirst({
      where: { network, wasmHash: contract.wasmHash, method: "SEP58_REBUILD", status: { in: ["PASSED", "FAILED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (lastRebuild && lastRebuild.finishedAt && Date.now() - lastRebuild.finishedAt.getTime() < STALE_MS) {
      // Keep the last rebuild result, but refresh the cheap checks (metadata,
      // SEP-55 attestation and its commit, Stellar Expert). runChecks does not
      // re-queue a rebuild that is still fresh.
      await this.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
      const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
      const fresh = await this.prisma.contract.findUniqueOrThrow({ where: { network_contractId: { network, contractId: contract.contractId } } });
      return { status: "complete" as const, contract: this.toContractInfo(fresh), verdict };
    }

    await this.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
    const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
    const latest = await this.prisma.checkRun.findFirst({ where: { network, wasmHash: contract.wasmHash }, orderBy: { createdAt: "desc" } });
    const status = latest?.status === "RUNNING" ? "running" : latest?.status === "QUEUED" ? "queued" : "complete";
    return { status: status as "queued" | "running" | "complete", contract: this.toContractInfo(contract), verdict };
  }

  async resolveAndEnsureForGuard(network: "testnet" | "mainnet", contractId: string, known?: { wasmHash: string | null; isBuiltIn: boolean }) {
    const info = known ?? await this.stellar.getContractWasmHash(network, contractId);
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn } as any,
      create: { network, contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn } as any,
    });

    if (info.isBuiltIn) {
      await this.storeBuiltInVerdict(network, contractId);
      const verdict = await this.currentVerdict(network, contractId, null);
      return { contract: this.toContractInfo({ ...contract, isBuiltIn: true, wasmHash: null }), verdict };
    }
    if (!info.wasmHash) {
      const verdict = await this.currentVerdict(network, contractId, null);
      return { contract: this.toContractInfo(contract), verdict };
    }

    await this.ensureWasmRecord(network, info.wasmHash);
    // run inline checks (META_PARSE + SEP55) with a short budget; queue rebuild
    await this.runChecks(network, contractId, info.wasmHash, { forceRebuild: false, inlineOnly: false });
    const verdict = await this.currentVerdict(network, contractId, info.wasmHash);
    const fresh = await this.prisma.contract.findUniqueOrThrow({ where: { network_contractId: { network, contractId } } });
    return { contract: this.toContractInfo(fresh), verdict };
  }

  private async resolveContract(network: "testnet" | "mainnet", id: string) {
    const trimmed = id.trim();
    if (!isContractId(trimmed)) throw new ApiError(400, "BAD_REQUEST", "Invalid contract id.");
    const info = await this.stellar.getContractWasmHash(network, trimmed);
    // Contract.wasmHash references Wasm.hash, so the Wasm row must exist first.
    if (info.wasmHash) await this.ensureWasmRecord(network, info.wasmHash);
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId: trimmed } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn } as any,
      create: { network, contractId: trimmed, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn } as any,
    });
    if (!info.wasmHash && info.isBuiltIn) await this.storeBuiltInVerdict(network, trimmed);
    // A contract seen for the first time gets its checks run inside
    // ensureWasmRecord, before this row exists, so no verdict was stored for
    // it. Derive one now from the checks that already finished, instead of
    // showing "Not verified" until a queued rebuild reports back.
    if (info.wasmHash) {
      const hasVerdict = await this.prisma.verdict.findFirst({ where: { network, contractId: contract.contractId } });
      if (!hasVerdict) await this.refreshVerdict(network, contract.contractId, info.wasmHash);
    }
    return { contractId: contract.contractId };
  }

  private async ensureWasmRecord(network: "testnet" | "mainnet", wasmHash: string) {
    const existing = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    if (existing && existing.sourceRepo !== null) return existing;

    const bytes = await this.stellar.getWasmBytes(network, wasmHash);
    const entries = parseMetaEntriesFromWasm(bytes);
    const meta = parseContractMeta(entries);
    const wasm = await this.prisma.wasm.upsert({
      where: { hash: wasmHash },
      update: {
        network, sizeBytes: bytes.length, sourceRepo: meta.sourceRepo, homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit, build: meta.sep58 as any, attestation: undefined,
      } as any,
      create: {
        hash: wasmHash, network, sizeBytes: bytes.length, sourceRepo: meta.sourceRepo, homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit, build: meta.sep58 as any,
      } as any,
    });

    // make sure META_PARSE exists
    await this.runChecks(network, null, wasmHash, { forceRebuild: false, inlineOnly: false });
    return (await this.prisma.wasm.findUnique({ where: { hash: wasmHash } }))!;
  }

  private async runChecks(network: "testnet" | "mainnet", contractId: string | null, wasmHash: string, opts: { forceRebuild: boolean; inlineOnly?: boolean }) {
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    if (!wasm) throw new ApiError(404, "NOT_FOUND", "Code not found.");

    // META_PARSE
    await this.upsertCheck(network, wasmHash, "META_PARSE", {
      status: "PASSED",
      summary: "Read contract metadata.",
      details: { wasmHash, sourceRepo: wasm.sourceRepo, homeDomain: wasm.homeDomain },
      finished: true,
    });

    // STELLAR_EXPERT (signal only; never changes the level)
    if (contractId && network === "testnet") {
      const expert = await this.checkStellarExpert(network, contractId);
      await this.upsertCheck(network, wasmHash, "STELLAR_EXPERT", expert);
    }

    // SEP55
    if (wasm.sourceRepo) {
      const existing = await this.latestCheck(network, wasmHash, "SEP55_ATTESTATION");
      if (!existing || opts.forceRebuild || existing.status === "ERROR") {
        const r = await this.github.verify(wasm.sourceRepo, wasmHash);
        await this.upsertCheck(network, wasmHash, "SEP55_ATTESTATION", {
          status: r.status,
          summary: r.summary,
          details: r.details,
          finished: true,
        });
        if (r.details.gitCommit && typeof r.details.gitCommit === "string") {
          await this.prisma.wasm.update({ where: { hash: wasmHash }, data: { gitCommit: r.details.gitCommit, attestation: r.details as any } as any });
        } else if (r.status === "PASSED") {
          await this.prisma.wasm.update({ where: { hash: wasmHash }, data: { attestation: r.details as any } as any });
        }
      }
    } else {
      await this.upsertCheck(network, wasmHash, "SEP55_ATTESTATION", {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
        finished: true,
      });
    }

    // SEP58
    const sep58 = (wasm.build as any);
    const canRebuild = !!(sep58?.bldimg && sep58?.source_sha256 && wasm.sourceRepo);
    if (!canRebuild) {
      await this.upsertCheck(network, wasmHash, "SEP58_REBUILD", {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
        finished: true,
      });
    } else {
      const existing = await this.latestCheck(network, wasmHash, "SEP58_REBUILD");
      const shouldQueue = opts.forceRebuild || !existing || (existing.status === "ERROR");
      const stillFresh = existing && existing.finishedAt && Date.now() - existing.finishedAt.getTime() < STALE_MS && ["PASSED","FAILED"].includes(existing.status);
      if (shouldQueue && !stillFresh) {
        const check = await this.createCheck(network, wasmHash, "SEP58_REBUILD", "QUEUED", "Rebuild queued.", { sourceRepo: wasm.sourceRepo, contractId });
        await this.dispatchRebuild(check.id, network, wasmHash, contractId);
      } else if (!existing) {
        const check = await this.createCheck(network, wasmHash, "SEP58_REBUILD", "QUEUED", "Rebuild queued.", { sourceRepo: wasm.sourceRepo, contractId });
        await this.dispatchRebuild(check.id, network, wasmHash, contractId);
      }
    }

    await this.refreshVerdict(network, contractId, wasmHash);
  }

  /**
   * Stellar Expert publishes a per-contract validation record on their public
   * API (`validation.status == "verified"`). It is a signal shown as a check,
   * never a Proofmark verdict level.
   */
  private async checkStellarExpert(network: "testnet" | "mainnet", contractId: string) {
    const host = network === "mainnet" ? "public" : "testnet";
    try {
      const res = await fetch(`https://api.stellar.expert/explorer/${host}/contract/${contractId}`, {
        headers: { "User-Agent": "proofmark" },
      });
      if (!res.ok) {
        return { status: "NOT_APPLICABLE" as CheckStatus, summary: "Stellar Expert has no record for this contract.", details: { httpStatus: res.status }, finished: true };
      }
      const json = (await res.json()) as { validation?: { status?: string; repository?: string; commit?: string } };
      const v = json.validation;
      if (v?.status === "verified") {
        return {
          status: "PASSED" as CheckStatus,
          summary: "Listed as validated on Stellar Expert.",
          details: { provider: "Stellar Expert", repository: v.repository ?? null, commit: v.commit ?? null },
          finished: true,
        };
      }
      return { status: "NOT_APPLICABLE" as CheckStatus, summary: "Not listed as validated on Stellar Expert.", details: {}, finished: true };
    } catch {
      return { status: "NOT_APPLICABLE" as CheckStatus, summary: "Stellar Expert wasn't reachable.", details: {}, finished: true };
    }
  }

  private async dispatchRebuild(checkId: string, network: string, wasmHash: string, contractId: string | null) {
    const repo = env().REBUILD_REPO;
    const token = env().GITHUB_TOKEN;
    if (!repo || !token) {
      // No runner configured: keep queued. Real runner can pick it up via callback/manual flow.
      await this.prisma.checkRun.update({ where: { id: checkId }, data: { summary: "Rebuild queued. Waiting for a rebuild runner.", details: { wasmHash, contractId, reason: "runner_not_configured" } as any } });
      return;
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${env().REBUILD_WORKFLOW}/dispatches`, {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "User-Agent": "proofmark",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "main", inputs: { checkId, network, wasmHash } }),
      });
      if (!res.ok) {
        const text = await res.text();
        await this.prisma.checkRun.update({ where: { id: checkId }, data: { status: "ERROR", summary: "Could not queue the rebuild.", error: text.slice(0, 500) } });
        return;
      }
      await this.prisma.checkRun.update({ where: { id: checkId }, data: { status: "QUEUED", summary: "Rebuild queued.", startedAt: new Date() } });
    } catch (e) {
      await this.prisma.checkRun.update({ where: { id: checkId }, data: { status: "ERROR", summary: "Could not queue the rebuild.", error: e instanceof Error ? e.message : String(e) } });
    }
  }

  async handleRebuildCallback(payload: { checkId: string; status: "PASSED" | "FAILED" | "ERROR"; originalHash?: string; rebuiltHash?: string; image?: string; sourceSha256?: string; sourceUri?: string; runUrl?: string; log?: string }, signature?: string | null) {
    const secret = env().REBUILD_CALLBACK_SECRET;
    if (secret) {
      const expected = createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
      if (!signature || signature !== expected) {
        throw new ApiError(401, "UNAUTHORIZED", "Invalid callback signature.");
      }
    } else if (env().ADMIN_TOKEN) {
      // fallback handled at controller
    }

    const check = await this.prisma.checkRun.findUnique({ where: { id: payload.checkId } });
    if (!check) throw new ApiError(404, "NOT_FOUND", "Check not found.");
    if (["PASSED", "FAILED"].includes(check.status)) return { ok: true }; // late/duplicate

    const details = {
      originalHash: payload.originalHash ?? check.wasmHash,
      rebuiltHash: payload.rebuiltHash ?? null,
      image: payload.image ?? null,
      sourceSha256: payload.sourceSha256 ?? null,
      sourceUri: payload.sourceUri ?? null,
      reason: payload.status === "FAILED" && payload.originalHash && payload.rebuiltHash && payload.originalHash !== payload.rebuiltHash ? "hash_mismatch" : undefined,
    };
    const summary = payload.status === "PASSED"
      ? "We rebuilt this contract from its published source and got identical code."
      : payload.status === "FAILED"
        ? (details.reason === "hash_mismatch" ? "The rebuilt code did not match the code on-chain." : "The rebuild did not pass.")
        : "We couldn't finish the rebuild. Try again.";

    await this.prisma.checkRun.update({
      where: { id: check.id },
      data: { status: payload.status, summary, details: details as any, runUrl: payload.runUrl ?? null, error: payload.log?.slice(0, 1000) ?? null, finishedAt: new Date() },
    });

    if (check.wasmHash) {
      // update wasm build info if provided
      if (payload.image || payload.sourceSha256 || payload.sourceUri) {
        await this.prisma.wasm.update({ where: { hash: check.wasmHash }, data: { build: { ...(await this.getWasmBuild(check.wasmHash)), image: payload.image, source_sha256: payload.sourceSha256, source_uri: payload.sourceUri } as any } }).catch(() => {});
      }
      await this.refreshVerdict(check.network as any, null, check.wasmHash);
    }
    return { ok: true };
  }

  private async getWasmBuild(hash: string) {
    const w = await this.prisma.wasm.findUnique({ where: { hash } });
    return (w?.build as Record<string, unknown>) ?? {};
  }

  private async refreshVerdict(network: "testnet" | "mainnet", contractId: string | null, wasmHash: string | null) {
    if (!wasmHash) return;
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    const checks = await this.latestChecks(network, wasmHash);
    const prev = await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } });
    const level = deriveLevel(checks.map((c) => ({ method: c.method as any, status: c.status as any, details: (c.details as any) ?? null })), { isBuiltIn: false, previousLevel: prev?.level as any });
    const reason = levelReason(level, { sourceRepo: wasm?.sourceRepo, gitCommit: wasm?.gitCommit });
    const checkedAt = new Date();

    // Write the verdict to the proofmark-verdicts contract when it changed.
    let onchainTxHash: string | null = prev?.onchainTxHash ?? null;
    const levelChanged = !prev || prev.level !== (level as any);
    if ((levelChanged || !onchainTxHash) && network === "testnet" && level !== "BUILT_IN") {
      const canonical = JSON.stringify({ network, wasmHash, level, checks: checks.map((c) => ({ id: c.id, method: c.method, status: c.status })) });
      const evidenceSha256 = sha256Hex(canonical);
      const evidenceUri = `${env().PUBLIC_API_URL}/v1/wasm/${network}/${wasmHash}`;
      onchainTxHash = await this.stellar.recordVerdict(wasmHash, level as any, evidenceSha256, evidenceUri);
    }

    const checksJson = checks.map((c) => ({ id: c.id, method: c.method, status: c.status })) as any;
    if (contractId) {
      await this.prisma.verdict.create({
        data: { network, contractId, wasmHash, level: level as any, reason, checks: checksJson, checkedAt, onchainTxHash } as any,
      });
    } else {
      // contract-specific rows are created on resolve/verify
      const contracts = await this.prisma.contract.findMany({ where: { network, wasmHash } });
      for (const c of contracts) {
        await this.prisma.verdict.create({ data: { network, contractId: c.contractId, wasmHash, level: level as any, reason, checks: checksJson, checkedAt, onchainTxHash } as any });
      }
    }
  }

  private async storeBuiltInVerdict(network: "testnet" | "mainnet", contractId: string): Promise<Verdict> {
    const checkedAt = new Date();
    const reason = levelReason("BUILT_IN");
    // no wasm hash; store verdict without wasm relation by using a synthetic? schema requires wasmHash.
    // For built-in SACs there is no wasm hash. We'll store a placeholder wasm record.
    const hash = "builtin-stellar-asset-contract";
    await this.prisma.wasm.upsert({
      where: { hash },
      update: { network } as any,
      create: { hash, network, sizeBytes: null } as any,
    });
    await this.prisma.contract.update({ where: { network_contractId: { network, contractId } }, data: { isBuiltIn: true, wasmHash: null } as any });
    const verdictRow = await this.prisma.verdict.create({ data: { network, contractId, wasmHash: hash, level: "BUILT_IN" as any, reason, checks: [] as any, checkedAt } as any });
    return this.toVerdict({ level: "BUILT_IN", reason, checkedAt, onchainTxHash: verdictRow.onchainTxHash });
  }

  async buildContractDetail(network: "testnet" | "mainnet", contractId: string): Promise<ContractDetail> {
    const contract = await this.prisma.contract.findUnique({ where: { network_contractId: { network, contractId } } });
    if (!contract) throw new ApiError(404, "NOT_FOUND", "Contract not found.");
    const wasm = contract.wasmHash ? await this.prisma.wasm.findUnique({ where: { hash: contract.wasmHash } }) : null;
    const verdict = await this.currentVerdict(network, contractId, contract.wasmHash);
    const checks = contract.wasmHash ? await this.latestChecks(network, contract.wasmHash) : [];
    const sharedWith = contract.wasmHash
      ? (await this.prisma.contract.findMany({ where: { network, wasmHash: contract.wasmHash, NOT: { contractId } }, take: 20 })).map((c) => this.toContractInfo(c))
      : [];

    return {
      contract: this.toContractInfo(contract),
      wasm: wasm ? this.toWasmInfo(wasm, verdict) : (contract.isBuiltIn ? null : null),
      verdict,
      checks: checks.map((c) => this.toCheck(c)),
      sharedWith,
    };
  }

  async currentVerdict(network: "testnet" | "mainnet", contractId: string | null, wasmHash: string | null): Promise<Verdict> {
    const row = contractId
      ? await this.prisma.verdict.findFirst({ where: { network, contractId }, orderBy: { checkedAt: "desc" } })
      : wasmHash
        ? await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } })
        : null;
    if (row) return this.toVerdict(row);
    if (contractId) {
      const c = await this.prisma.contract.findUnique({ where: { network_contractId: { network, contractId } } });
      if (c?.isBuiltIn) return { level: "BUILT_IN", label: levelLabel("BUILT_IN"), reason: levelReason("BUILT_IN"), checkedAt: new Date().toISOString(), staleness: "fresh" };
    }
    return { level: "NONE", label: levelLabel("NONE"), reason: levelReason("NONE"), checkedAt: new Date().toISOString(), staleness: "fresh" };
  }

  private async latestChecks(network: "testnet" | "mainnet", wasmHash: string) {
    const methods: CheckMethod[] = ["META_PARSE", "SEP55_ATTESTATION", "SEP58_REBUILD", "STELLAR_EXPERT"];
    const out = [] as any[];
    for (const method of methods) {
      const row = await this.prisma.checkRun.findFirst({ where: { network, wasmHash, method: method as any }, orderBy: { createdAt: "desc" } });
      if (row) out.push(row);
    }
    return out;
  }

  private async latestCheck(network: "testnet" | "mainnet", wasmHash: string, method: CheckMethod) {
    return this.prisma.checkRun.findFirst({ where: { network, wasmHash, method: method as any }, orderBy: { createdAt: "desc" } });
  }

  private async upsertCheck(network: "testnet" | "mainnet", wasmHash: string, method: CheckMethod, data: { status: CheckStatus; summary: string; details: Record<string, unknown>; finished: boolean }) {
    const existing = await this.latestCheck(network, wasmHash, method);
    if (existing && (existing.status === "QUEUED" || existing.status === "RUNNING") && !data.finished) return existing;
    if (existing && existing.status === data.status && !["ERROR"].includes(data.status)) return existing;
    return this.createCheck(network, wasmHash, method, data.status, data.summary, data.details, data.finished);
  }

  private async createCheck(network: "testnet" | "mainnet", wasmHash: string, method: CheckMethod, status: CheckStatus, summary: string, details: Record<string, unknown>, finished = false) {
    return this.prisma.checkRun.create({
      data: {
        network, wasmHash, method: method as any, status: status as any, summary, details: details as any,
        startedAt: new Date(), finishedAt: finished ? new Date() : null,
      } as any,
    });
  }

  toContractInfo(c: any) {
    return {
      id: c.contractId ?? c.id,
      network: c.network,
      wasmHash: c.wasmHash ?? null,
      displayName: c.displayName ?? c.registryName ?? null,
      registry: c.registry ?? (c.registryName ? { name: c.registryName } : null),
      isBuiltIn: !!c.isBuiltIn,
    };
  }

  toWasmInfo(w: any, verdict?: Verdict) {
    return {
      hash: w.hash,
      sizeBytes: w.sizeBytes ?? null,
      sourceRepo: w.sourceRepo ?? null,
      homeDomain: w.homeDomain ?? null,
      gitCommit: w.gitCommit ?? null,
      build: (w.build as any) ?? null,
      attestation: (w.attestation as any) ?? null,
      onchainTxHash: verdict?.onchainTxHash ?? null,
    };
  }

  toCheck(c: any) {
    return {
      id: c.id,
      method: c.method,
      status: c.status,
      summary: c.summary ?? "",
      details: (c.details as Record<string, unknown>) ?? {},
      startedAt: c.startedAt ? c.startedAt.toISOString() : null,
      finishedAt: c.finishedAt ? c.finishedAt.toISOString() : null,
    };
  }

  toVerdict(v: any): Verdict {
    const checkedAt = v.checkedAt instanceof Date ? v.checkedAt : new Date(v.checkedAt ?? Date.now());
    return {
      level: v.level,
      label: levelLabel(v.level),
      reason: v.reason,
      checkedAt: checkedAt.toISOString(),
      staleness: staleness(checkedAt),
      onchainTxHash: v.onchainTxHash ?? null,
    };
  }
}
