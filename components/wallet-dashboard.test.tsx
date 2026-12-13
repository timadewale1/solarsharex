import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requestWalletWithdrawal: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => name,
  doc: (_db: unknown, name: string) => name,
  onSnapshot: (target: string, callback: (snapshot: unknown) => void) => {
    if (target === "wallets") {
      callback({ exists: () => true, data: () => ({ availableBalanceKobo: 100_000 }) });
    } else if (target === "payoutAccounts") {
      callback({ exists: () => true, data: () => ({ accountName: "Test User" }) });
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
  savePayoutAccount: vi.fn(),
}));

import { WalletDashboard } from "./wallet-dashboard";

describe("WalletDashboard", () => {
  beforeEach(() => {
    mocks.requestWalletWithdrawal.mockReset();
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
});
