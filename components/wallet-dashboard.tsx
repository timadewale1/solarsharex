"use client";

import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { getPayoutBanks, requestWalletWithdrawal, savePayoutAccount } from "@/lib/booking-actions";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

type WalletData = {
  availableBalanceKobo?: number;
  heldBalanceKobo?: number;
  totalBalanceKobo?: number;
  availableBalance?: number;
  heldBalance?: number;
};

type PayoutAccount = {
  accountName?: string;
  accountNumberLast4?: string;
  bankCode?: string;
  bankName?: string;
};

type PayoutBank = {
  name: string;
  code: string;
};

type PayoutRecord = {
  id: string;
  amountKobo?: number;
  status?: string;
  createdAt?: { toDate?: () => Date };
};

function formatNgn(amountKobo: number | undefined) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export function WalletDashboard() {
  const [userId, setUserId] = useState("");
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [banks, setBanks] = useState<PayoutBank[]>([]);
  const [bankSearch, setBankSearch] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [amountNgn, setAmountNgn] = useState("");
  const [editingAccount, setEditingAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banksLoading, setBanksLoading] = useState(true);
  const [banksError, setBanksError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    getPayoutBanks()
      .then((result) => {
        if (active) setBanks(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setBanksError(
            error instanceof Error ? error.message : "Could not load the bank list from Paystack.",
          );
        }
      })
      .finally(() => {
        if (active) setBanksLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    setUserId(uid);
    const firestore = getFirebaseFirestore();
    const stopWallet = onSnapshot(
      doc(firestore, "wallets", uid),
      (snapshot) => {
        setWallet(snapshot.exists() ? (snapshot.data() as WalletData) : null);
      },
      snapshotErrorHandler('components/wallet-dashboard.tsx doc(firestore, "wallets", uid)'),
    );
    const stopAccount = onSnapshot(
      doc(firestore, "payoutAccounts", uid),
      (snapshot) => {
        setAccount(snapshot.exists() ? (snapshot.data() as PayoutAccount) : null);
      },
      snapshotErrorHandler('components/wallet-dashboard.tsx doc(firestore, "payoutAccounts", uid)'),
    );
    const stopPayouts = onSnapshot(
      query(collection(firestore, "payouts"), where("userId", "==", uid)),
      (snapshot) =>
        setPayouts(
          snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }) as PayoutRecord)
            .sort(
              (left, right) =>
                (right.createdAt?.toDate?.().getTime() ?? 0) -
                (left.createdAt?.toDate?.().getTime() ?? 0),
            ),
        ),
      snapshotErrorHandler(
        'components/wallet-dashboard.tsx query(collection(firestore, "payouts"), where("userId", "==", uid))',
      ),
    );
    return () => {
      stopWallet();
      stopAccount();
      stopPayouts();
    };
  }, []);

  async function submitAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const verified = await savePayoutAccount({ bankCode, accountNumber });
      setAccount(verified);
      setAccountNumber("");
      setEditingAccount(false);
      setMessage("Bank account verified and saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not verify this bank account.");
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(amountNgn);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amount * 100)) {
      setMessage("Enter a valid withdrawal amount in naira.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await requestWalletWithdrawal(Math.round(amount * 100));
      setAmountNgn("");
      setMessage(`Withdrawal ${result.payoutId} is being processed.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not request a withdrawal.");
    } finally {
      setBusy(false);
    }
  }

  const availableBalanceKobo =
    wallet?.availableBalanceKobo ??
    (typeof wallet?.availableBalance === "number" ? Math.round(wallet.availableBalance * 100) : 0);
  const heldBalanceKobo =
    wallet?.heldBalanceKobo ??
    (typeof wallet?.heldBalance === "number" ? Math.round(wallet.heldBalance * 100) : 0);
  const filteredBanks = banks.filter((bank) =>
    bank.name.toLocaleLowerCase().includes(bankSearch.trim().toLocaleLowerCase()),
  );
  const payoutBankName =
    account?.bankName ?? banks.find((bank) => bank.code === account?.bankCode)?.name;
  return (
    <section className="space-y-4 rounded-xl border border-[#dce6dc] bg-white p-5">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
          Wallet and payouts
        </p>
        <h3 className="mt-1 text-lg font-extrabold">Available balance</h3>
        <p className="mt-2 text-2xl font-extrabold">{formatNgn(availableBalanceKobo)}</p>
        <p className="mt-1 text-xs text-[#718078]">
          {formatNgn(heldBalanceKobo)} is currently reserved for pending withdrawals.
        </p>
      </div>

      {account && !editingAccount ? (
        <div className="rounded-lg bg-[#f6f8f4] p-4 text-sm">
          <p className="font-bold">{account.accountName || "Verified account"}</p>
          <p className="mt-1 text-xs text-[#718078]">
            {payoutBankName || "Verified bank account"} · ending {account.accountNumberLast4}
          </p>
          <button
            type="button"
            onClick={() => setEditingAccount(true)}
            className="mt-3 text-xs font-bold text-[#2d8242]"
          >
            Change bank account
          </button>
        </div>
      ) : (
        <PendingForm onSubmit={submitAccount} className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Search banks
            <input
              type="search"
              name="bankSearch"
              value={bankSearch}
              onChange={(event) => {
                setBankSearch(event.target.value);
                setBankCode("");
              }}
              placeholder="Type a bank name"
              autoComplete="off"
              className="mt-1 w-full rounded-md border border-[#dce6dc] p-3"
            />
          </label>
          <label className="text-xs font-semibold">
            Bank
            <select
              name="bank"
              value={bankCode}
              onChange={(event) => setBankCode(event.target.value)}
              required
              disabled={banksLoading || !!banksError || banks.length === 0}
              className="mt-1 w-full rounded-md border border-[#dce6dc] bg-white p-3 disabled:opacity-50"
            >
              <option value="">Select a bank</option>
              {filteredBanks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
            {!banksLoading && !banksError && filteredBanks.length === 0 && (
              <span className="mt-1 block font-normal text-[#718078]">
                No banks match that search.
              </span>
            )}
          </label>
          <label className="text-xs font-semibold">
            Account number
            <input
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
              inputMode="numeric"
              maxLength={10}
              required
              className="mt-1 w-full rounded-md border border-[#dce6dc] p-3"
            />
          </label>
          <PendingSubmitButton
            pendingLabel="Verifying account…"
            disabled={busy || banksLoading || !!banksError || !bankCode}
            className="self-end rounded-md bg-[#173c2b] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
          >
            {banksLoading ? "Loading banks…" : "Verify bank"}
          </PendingSubmitButton>
        </PendingForm>
      )}
      {banksError && (
        <p role="alert" className="rounded-lg bg-[#fff3ed] p-3 text-xs text-[#a33b1f]">
          Could not load banks: {banksError}
        </p>
      )}
      {account && (
        <PendingForm onSubmit={withdraw} className="flex flex-wrap items-end gap-3">
          <label className="min-w-48 text-xs font-semibold">
            Withdrawal amount (NGN)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amountNgn}
              onChange={(event) => setAmountNgn(event.target.value)}
              required
              className="mt-1 w-full rounded-md border border-[#dce6dc] p-3"
            />
          </label>
          <PendingSubmitButton
            pendingLabel="Requesting withdrawal…"
            disabled={busy || availableBalanceKobo <= 0}
            className="rounded-md bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
          >
            Withdraw
          </PendingSubmitButton>
        </PendingForm>
      )}
      {account && (
        <p className="text-[11px] leading-5 text-[#718078]">
          No separate withdrawal charge is deducted from your wallet. Transfer costs are covered by
          the platform commission.
        </p>
      )}
      {message && (
        <p role="status" className="rounded-lg bg-[#eef5ed] p-3 text-xs text-[#28743b]">
          {message}
        </p>
      )}
      {!!userId && (
        <div>
          <h4 className="text-sm font-extrabold">Withdrawal history</h4>
          {payouts.length ? (
            <ul className="mt-2 divide-y divide-[#edf1ed]">
              {payouts.slice(0, 10).map((payout) => (
                <li key={payout.id} className="flex justify-between gap-3 py-2 text-xs">
                  <span>{formatNgn(payout.amountKobo)}</span>
                  <span className="capitalize text-[#718078]">{payout.status || "pending"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-[#718078]">No withdrawal requests yet.</p>
          )}
        </div>
      )}
    </section>
  );
}
