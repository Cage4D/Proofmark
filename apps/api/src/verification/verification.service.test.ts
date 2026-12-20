import { describe, expect, it, vi } from "vitest";
import { VerificationService } from "./verification.service";

const CONTRACT = "C" + "A".repeat(55);
const WASM = "e".repeat(64);

function setup(existingVerdict: unknown) {
  const prisma: any = {
    wasm: { findUnique: vi.fn().mockResolvedValue({ hash: WASM, sourceRepo: "github:Cage4D/Proofmark" }) },
    contract: { upsert: vi.fn().mockResolvedValue({ network: "testnet", contractId: CONTRACT, wasmHash: WASM }) },
    verdict: { findFirst: vi.fn().mockResolvedValue(existingVerdict) },
  };
  const stellar: any = { getContractWasmHash: vi.fn().mockResolvedValue({ wasmHash: WASM, isBuiltIn: false }) };
  const svc = new VerificationService(prisma, stellar, {} as any);
  const refresh = vi.spyOn(svc as any, "refreshVerdict").mockResolvedValue(undefined);
  vi.spyOn(svc as any, "buildContractDetail").mockResolvedValue({});
  return { svc, refresh };
}

describe("VerificationService.getContractDetail", () => {
  it("stores a verdict for a contract seen for the first time", async () => {
    const { svc, refresh } = setup(null);
    await svc.getContractDetail("testnet", CONTRACT);
    expect(refresh).toHaveBeenCalledWith("testnet", CONTRACT, WASM);
  });

  it("leaves an existing verdict alone", async () => {
    const { svc, refresh } = setup({ id: "v1", level: "ATTESTED" });
    await svc.getContractDetail("testnet", CONTRACT);
    expect(refresh).not.toHaveBeenCalled();
  });
});
