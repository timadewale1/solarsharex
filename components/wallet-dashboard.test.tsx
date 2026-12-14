import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requestWalletWithdrawal: vi.fn(),
  getPayoutBanks: vi.fn(),
  savePayoutAccount: vi.fn(),
  payoutAccount: { accountName: "Test User" } as Record<string, unknown> | null,
}));

vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => name,
  doc: (_db: unknown, name: string) => name,
  onSnapshot: (target: string, callback: (snapshot: unknown) => void) => {
    if (target === "wallets") {
      callback({ exists: () => true, data: () => ({ availableBalanceKobo: 100_000 }) });
    } else if (target === "payoutAccounts") {
      callback({
        exists: () => mocks.payoutAccount !== null,
        data: () => mocks.payoutAccount,
      });
    } else {
      callback({ docs: [] });
    }
    return () => {};
  },
  query: (collectionName: string) => collectionName,
  where: vi.fn(),
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({ currentUser: { uid: "user-1" } }),
  getFirebaseFirestore: () => ({}),
}));

vi.mock("@/lib/booking-actions", () => ({
  requestWalletWithdrawal: mocks.requestWalletWithdrawal,
  getPayoutBanks: mocks.getPayoutBanks,
  savePayoutAccount: mocks.savePayoutAccount,
}));

import { WalletDashboard } from "./wallet-dashboard";

describe("WalletDashboard", () => {
  beforeEach(() => {
    mocks.requestWalletWithdrawal.mockReset();
    mocks.getPayoutBanks.mockReset();
    mocks.getPayoutBanks.mockResolvedValue([
      { name: "Access Bank", code: "044" },
      { name: "Guaranty Trust Bank", code: "058" },
    ]);
    mocks.savePayoutAccount.mockReset();
    mocks.savePayoutAccount.mockResolvedValue({
      userId: "user-1",
      accountName: "Test User",
      accountNumberLast4: "6789",
      bankCode: "044",
      bankName: "Access Bank",
    });
    mocks.payoutAccount = { accountName: "Test User" };
  });

  it("allows a withdrawal without a transfer-fee quote", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<WalletDashboard />);
    });

    const withdrawButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Withdraw",
    );
    expect(container.textContent).not.toContain("Check transfer fee");
    expect(withdrawButton).toBeDefined();
    expect(withdrawButton?.disabled).toBe(false);

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("shows a pending state while a withdrawal is processing", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    let finishWithdrawal!: (result: { payoutId: string }) => void;
    mocks.requestWalletWithdrawal.mockReturnValue(
      new Promise((resolve) => {
        finishWithdrawal = resolve;
      }),
    );
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<WalletDashboard />));
    const amountInput = container.querySelector<HTMLInputElement>('input[type="number"]');
    const withdrawButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Withdraw"),
    );
    const form = withdrawButton?.closest("form");
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!amountInput || !withdrawButton || !form || !setInputValue) {
      throw new Error("The withdrawal form was not rendered.");
    }

    await act(async () => {
      setInputValue.call(amountInput, "25");
      amountInput.dispatchEvent(new Event("input", { bubbles: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.requestWalletWithdrawal).toHaveBeenCalledWith(2500);
    expect(withdrawButton.disabled).toBe(true);
    expect(withdrawButton.getAttribute("aria-busy")).toBe("true");
    expect(withdrawButton.textContent).toContain("Requesting withdrawal…");

    await act(async () => finishWithdrawal({ payoutId: "payout-1" }));
    expect(withdrawButton.disabled).toBe(false);
    expect(withdrawButton.textContent).toContain("Withdraw");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("offers a searchable bank-name selector instead of asking for a bank code", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.payoutAccount = null;
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<WalletDashboard />);
      await Promise.resolve();
    });

    expect(container.querySelector('input[name="bankSearch"]')).not.toBeNull();
    expect(container.querySelector('select[name="bank"]')).not.toBeNull();
    expect(container.querySelector('input[name="bankCode"]')).toBeNull();
    expect(container.textContent).toContain("Access Bank");
    expect(container.textContent).toContain("Guaranty Trust Bank");
    expect(mocks.getPayoutBanks).toHaveBeenCalledOnce();

    const search = container.querySelector<HTMLInputElement>('input[name="bankSearch"]');
    const bankSelect = container.querySelector<HTMLSelectElement>('select[name="bank"]');
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!search || !bankSelect || !setInputValue) {
      throw new Error("The searchable bank selector was not rendered.");
    }

    await act(async () => {
      setInputValue.call(search, "Access");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const bankOptions = Array.from(bankSelect.options).map((option) => option.textContent);
    expect(bankOptions).toContain("Access Bank");
    expect(bankOptions).not.toContain("Guaranty Trust Bank");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("shows the verified bank name and never displays the bank code", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.payoutAccount = {
      accountName: "Test User",
      accountNumberLast4: "6789",
      bankCode: "044",
      bankName: "Access Bank",
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<WalletDashboard />));

    expect(container.textContent).toContain("Access Bank");
    expect(container.textContent).not.toContain("044");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("submits the selected bank code and account number for verification", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.payoutAccount = null;
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<WalletDashboard />);
      await Promise.resolve();
    });

    const bankSelect = container.querySelector<HTMLSelectElement>('select[name="bank"]');
    const accountNumber = container.querySelector<HTMLInputElement>('input[maxlength="10"]');
    const selectValueSetter = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    )?.set;
    const inputValueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    const form = container.querySelector("form");
    if (!bankSelect || !accountNumber || !selectValueSetter || !inputValueSetter || !form) {
      throw new Error("The payout account form was not rendered.");
    }

    await act(async () => {
      selectValueSetter.call(bankSelect, "044");
      bankSelect.dispatchEvent(new Event("change", { bubbles: true }));
      inputValueSetter.call(accountNumber, "0123456789");
      accountNumber.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.savePayoutAccount).toHaveBeenCalledWith({
      bankCode: "044",
      accountNumber: "0123456789",
    });

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("requires a bank to be reselected after changing the bank search", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.payoutAccount = null;
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<WalletDashboard />);
      await Promise.resolve();
    });

    const bankSelect = container.querySelector<HTMLSelectElement>('select[name="bank"]');
    const search = container.querySelector<HTMLInputElement>('input[name="bankSearch"]');
    const selectValueSetter = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    )?.set;
    const inputValueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    if (!bankSelect || !search || !selectValueSetter || !inputValueSetter) {
      throw new Error("The searchable bank selector was not rendered.");
    }

    await act(async () => {
      selectValueSetter.call(bankSelect, "044");
      bankSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      inputValueSetter.call(search, "Guaranty");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const verifyButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Verify bank"),
    );
    expect(verifyButton?.disabled).toBe(true);

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
