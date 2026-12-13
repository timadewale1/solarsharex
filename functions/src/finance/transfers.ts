import { createHash } from "node:crypto";

export interface PayoutWalletBalance {
  availableBalanceKobo: number;
  heldBalanceKobo: number;
  totalBalanceKobo: number;
}

export type PayoutOutcome = "success" | "failed";

export function readWalletBalanceInKobo(value: unknown): PayoutWalletBalance {
  const wallet =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const hasKoboBalance = ["availableBalanceKobo", "heldBalanceKobo", "totalBalanceKobo"].some(
    (key) => key in wallet,
  );
  const toKobo = (raw: unknown, label: string) => {
    const amount = raw === undefined || raw === null ? 0 : Number(raw);
    const amountKobo = Math.round(amount * (hasKoboBalance ? 1 : 100));
    if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(amountKobo)) {
      throw new Error(`Wallet ${label} is invalid.`);
    }
    return amountKobo;
  };
  const availableBalanceKobo = toKobo(
    wallet[hasKoboBalance ? "availableBalanceKobo" : "availableBalance"] ??
      (!hasKoboBalance ? wallet.balance : undefined),
    "available balance",
  );
  const heldBalanceKobo = toKobo(
    hasKoboBalance ? wallet.heldBalanceKobo : wallet.heldBalance,
    "held balance",
  );
  const totalBalanceKobo = toKobo(
    hasKoboBalance
      ? (wallet.totalBalanceKobo ?? availableBalanceKobo + heldBalanceKobo)
      : (wallet.totalBalance ?? (availableBalanceKobo + heldBalanceKobo) / 100),
    "total balance",
  );
  if (
    !Number.isSafeInteger(availableBalanceKobo + heldBalanceKobo) ||
    availableBalanceKobo + heldBalanceKobo !== totalBalanceKobo
  ) {
    throw new Error("Wallet balance record is inconsistent.");
  }
  return { availableBalanceKobo, heldBalanceKobo, totalBalanceKobo };
}

export function reservePayoutBalance(
  wallet: PayoutWalletBalance,
  amountKobo: number,
): PayoutWalletBalance {
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    throw new Error("Withdrawal amount is invalid.");
  }
  if (
    ![wallet.availableBalanceKobo, wallet.heldBalanceKobo, wallet.totalBalanceKobo].every(
      (amount) => Number.isSafeInteger(amount) && amount >= 0,
    ) ||
    wallet.availableBalanceKobo > wallet.totalBalanceKobo ||
    wallet.heldBalanceKobo > wallet.totalBalanceKobo ||
    !Number.isSafeInteger(wallet.availableBalanceKobo + wallet.heldBalanceKobo) ||
    wallet.availableBalanceKobo + wallet.heldBalanceKobo !== wallet.totalBalanceKobo
  ) {
    throw new Error("Wallet balance record is invalid.");
  }
  if (amountKobo > wallet.availableBalanceKobo) {
    throw new Error("Withdrawal amount exceeds the available balance.");
  }
  return {
    availableBalanceKobo: wallet.availableBalanceKobo - amountKobo,
    heldBalanceKobo: wallet.heldBalanceKobo + amountKobo,
    totalBalanceKobo: wallet.totalBalanceKobo,
  };
}

export function applyPayoutOutcome(
  wallet: PayoutWalletBalance,
  amountKobo: number,
  outcome: PayoutOutcome,
): PayoutWalletBalance {
  if (
    !Number.isSafeInteger(amountKobo) ||
    amountKobo <= 0 ||
    ![wallet.availableBalanceKobo, wallet.heldBalanceKobo, wallet.totalBalanceKobo].every(
      (amount) => Number.isSafeInteger(amount) && amount >= 0,
    ) ||
    wallet.heldBalanceKobo < amountKobo ||
    wallet.availableBalanceKobo + wallet.heldBalanceKobo !== wallet.totalBalanceKobo ||
    !Number.isSafeInteger(wallet.availableBalanceKobo + wallet.heldBalanceKobo) ||
    (outcome === "success" && wallet.totalBalanceKobo < amountKobo)
  ) {
    throw new Error("Withdrawal hold is invalid.");
  }
  if (outcome === "success") {
    return {
      availableBalanceKobo: wallet.availableBalanceKobo,
      heldBalanceKobo: wallet.heldBalanceKobo - amountKobo,
      totalBalanceKobo: wallet.totalBalanceKobo - amountKobo,
    };
  }
  return {
    availableBalanceKobo: wallet.availableBalanceKobo + amountKobo,
    heldBalanceKobo: wallet.heldBalanceKobo - amountKobo,
    totalBalanceKobo: wallet.totalBalanceKobo,
  };
}

export function createWithdrawalReference(payoutId: string): string {
  const digest = createHash("sha256").update(payoutId).digest("hex").slice(0, 40);
  return `SSXW_${digest}`;
}
