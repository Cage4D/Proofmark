import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GuardModal, type GuardRow, type GuardState } from "./GuardDialog";

const copycat: GuardRow = { contractId: "CCXAGYDV", name: "Copycat", level: "NONE", isBuiltIn: false, reason: "No build proof found for this code." };
const ready = (over: Partial<Extract<GuardState, { status: "ready" }>>): GuardState =>
  ({ status: "ready", decision: "WARN", summary: "1 contract has no build proof.", contracts: [copycat], ...over });

const onSign = vi.fn();
const onCancel = vi.fn();
const show = (state: GuardState, acknowledged = false) =>
  render(<GuardModal state={state} acknowledged={acknowledged} onSign={onSign} onCancel={onCancel} />);
const button = (name: string) => screen.queryByRole<HTMLButtonElement>("button", { name });

beforeAll(() => {
  // jsdom has the element but not its methods.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(() => vi.clearAllMocks());

describe("GuardModal", () => {
  it("makes Don't sign the first choice, and holds back Sign anyway until the box is ticked", () => {
    const { rerender } = show(ready({}));
    expect(document.activeElement).toBe(button("Don't sign"));
    expect(button("Sign anyway")?.disabled).toBe(true);
    rerender(<GuardModal state={ready({})} acknowledged onSign={onSign} onCancel={onCancel} />);
    fireEvent.click(button("Sign anyway")!);
    expect(onSign).toHaveBeenCalledOnce();
  });

  it("offers no way to sign a contract that isn't its published source", () => {
    show(ready({ decision: "BLOCK", contracts: [{ ...copycat, level: "MISMATCH" }] }), true);
    expect(button("Don't sign")).not.toBeNull();
    expect(button("Sign anyway")).toBeNull();
    expect(button("Continue to sign")).toBeNull();
  });

  it("offers no way to sign when the check failed", () => {
    show({ status: "failed", message: "Stellar isn't answering." });
    expect(button("Continue to sign")).toBeNull();
    expect(button("Sign anyway")).toBeNull();
    expect(button("Try again")).not.toBeNull();
  });

  it("stays open when a double-click lands on the backdrop, and closes on a later click there", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    show(ready({}));
    const dialog = screen.getByRole("dialog");
    now.mockReturnValue(1200);
    fireEvent.mouseDown(dialog);
    expect(onCancel).not.toHaveBeenCalled();
    now.mockReturnValue(3000);
    fireEvent.mouseDown(dialog);
    expect(onCancel).toHaveBeenCalledOnce();
    now.mockRestore();
  });

  it("shows every place the money goes, and says when a contract's code changed", () => {
    const me = "GA3LIEVZEKRNZVI4";
    show(ready({
      account: me,
      contracts: [{ ...copycat, previousCode: { wasmHash: "aa", level: "MATCHED", lastCheckedAt: "2026-12-26T00:00:00Z" } }],
      moves: [
        { asset: "USDC", issuer: "G1", amount: "9.9", from: me, to: "CCXAGYDV" },
        { asset: "USDC", issuer: "G1", amount: "0.1", from: me, to: "GDJHDCVK5GLQUZ4Y" },
      ],
    }));
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toContain("From your account to Copycat9.9 USDC");
    expect(rows).toContain("From your account to GDJH…UZ4Y0.1 USDC");
    expect(screen.getByText(/code has changed since we last checked it/)).toBeTruthy();
  });
});

describe("money that goes somewhere the call doesn't name", () => {
  const verified: GuardRow = { ...copycat, name: "Vault", level: "MATCHED" };
  const skim = { asset: "USDC", issuer: "G1", amount: "0.1", from: "CCXAGYDV", to: "GDJHDCVK5GLQUZ4Y" };

  it("stops a verified contract too, and names what the person is accepting", () => {
    show(ready({ contracts: [verified], moves: [skim], unexpected: [skim] }));
    expect(document.activeElement).toBe(button("Don't sign"));
    expect(button("Sign anyway")?.disabled).toBe(true);
    expect(screen.getByRole("checkbox", { name: "I understand 0.1 USDC goes to an address this call doesn't name." })).toBeTruthy();
    expect(screen.getByText("This call doesn't name that address.")).toBeTruthy();
  });

  it("says when an unverified contract sends nothing to an unnamed address", () => {
    show(ready({ moves: [skim], unexpected: [] }));
    expect(screen.getByText(/don't go to any unnamed address/)).toBeTruthy();
  });

  it("says that verified doesn't mean safe before someone signs", () => {
    show(ready({ decision: "OK", contracts: [verified] }));
    expect(button("Continue to sign")).not.toBeNull();
    expect(screen.getByText(/doesn't mean the code is safe/)).toBeTruthy();
  });
});
