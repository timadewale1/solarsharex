import { describe, expect, it } from "vitest";
import {
  applyPayoutOutcome,
  createWithdrawalReference,
  readWalletBalanceInKobo,
  reservePayoutBalance,
} from "./transfers";

describe("wallet withdrawal balance transitions", () => {
  const wallet = {
    availableBalanceKobo: 500_000,
    heldBalanceKobo: 100_000,
    totalBalanceKobo: 600_000,
  };

  it("migrates legacy naira balances to validated kobo balances", () => {
    expect(
      readWalletBalanceInKobo({
        availableBalance: 123.45,
        heldBalance: 10,
        totalBalance: 133.45,
      }),
    ).toEqual({
      availableBalanceKobo: 12_345,
      heldBalanceKobo: 1_000,
      totalBalanceKobo: 13_345,
    });
  });

  it("reserves only available funds without changing total balance", () => {
    expect(reservePayoutBalance(wallet, 200_000)).toEqual({
      availableBalanceKobo: 300_000,
      heldBalanceKobo: 300_000,
      totalBalanceKobo: 600_000,
    });
  });

  it("rejects amounts above available funds and invalid amounts", () => {
    expect(() => reservePayoutBalance(wallet, 500_001)).toThrow(
      "Withdrawal amount exceeds the available balance.",
    );
    expect(() => reservePayoutBalance(wallet, 0)).toThrow("Withdrawal amount is invalid.");
  });

  it("settles successful transfers and releases failed transfer holds", () => {
    const reserved = reservePayoutBalance(wallet, 200_000);
    expect(applyPayoutOutcome(reserved, 200_000, "success")).toEqual({
      availableBalanceKobo: 300_000,
      heldBalanceKobo: 100_000,
      totalBalanceKobo: 400_000,
    });
    expect(applyPayoutOutcome(reserved, 200_000, "failed")).toEqual(wallet);
  });

  it("creates stable, distinct transfer references for payout records", () => {
    expect(createWithdrawalReference("payout-1")).toBe(createWithdrawalReference("payout-1"));
    expect(createWithdrawalReference("payout-1")).not.toBe(createWithdrawalReference("payout-2"));
  });
});
