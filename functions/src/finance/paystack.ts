import { timingSafeEqual, createHmac } from "node:crypto";

const PAYSTACK_API = "https://api.paystack.co";

export interface PaystackCheckoutResponse {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface PaystackTransaction {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  id?: number;
  channel?: string;
  fees?: number | null;
  metadata?: Record<string, unknown> | string | null;
}

export interface InitializePaystackTransaction {
  email: string;
  amount: number;
  reference: string;
  metadata: Record<string, string>;
}

export interface ResolvedBankAccount {
  accountName: string;
  accountNumber: string;
}

export interface PaystackBank {
  name: string;
  code: string;
}

export interface PaystackTransferResult {
  reference: string;
  transferCode: string | null;
  status: string;
}

export class PaystackApiError extends Error {
  constructor(
    message: string,
    readonly definitive = false,
  ) {
    super(message);
    this.name = "PaystackApiError";
  }
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer | string,
  signature: string | undefined,
  secretKey: string,
): boolean {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature) || !secretKey) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export class PaystackClient {
  constructor(
    private readonly secretKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!secretKey) throw new PaystackApiError("Paystack is not configured.");
  }

  async initializeTransaction(
    input: InitializePaystackTransaction,
  ): Promise<PaystackCheckoutResponse> {
    const response = await this.fetcher(`${PAYSTACK_API}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const result = await this.readResponse(response, "Paystack checkout initialization failed.");
    const data = result.data;
    if (
      typeof data.authorization_url !== "string" ||
      typeof data.access_code !== "string" ||
      data.reference !== input.reference
    ) {
      throw new PaystackApiError("Paystack returned an invalid checkout response.");
    }
    return {
      authorizationUrl: data.authorization_url,
      accessCode: data.access_code,
      reference: data.reference,
    };
  }

  async verifyTransaction(reference: string): Promise<PaystackTransaction> {
    const response = await this.fetcher(
      `${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${this.secretKey}` },
      },
    );
    const result = await this.readResponse(response, "Paystack transaction verification failed.");
    const data = result.data;
    if (
      typeof data.status !== "string" ||
      typeof data.reference !== "string" ||
      typeof data.amount !== "number" ||
      typeof data.currency !== "string"
    ) {
      throw new PaystackApiError("Paystack returned an invalid transaction verification.");
    }
    return {
      status: data.status,
      reference: data.reference,
      amount: data.amount,
      currency: data.currency,
      ...(typeof data.id === "number" ? { id: data.id } : {}),
      ...(typeof data.channel === "string" ? { channel: data.channel } : {}),
      ...(typeof data.fees === "number" || data.fees === null ? { fees: data.fees } : {}),
      ...(typeof data.metadata === "string" ||
      (data.metadata !== null && typeof data.metadata === "object")
        ? { metadata: data.metadata as PaystackTransaction["metadata"] }
        : {}),
    };
  }

  async resolveBankAccount(accountNumber: string, bankCode: string): Promise<ResolvedBankAccount> {
    const query = new URLSearchParams({ account_number: accountNumber, bank_code: bankCode });
    const response = await this.fetcher(`${PAYSTACK_API}/bank/resolve?${query}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${this.secretKey}` },
    });
    const { data } = await this.readResponse(response, "Bank account verification failed.");
    if (typeof data.account_name !== "string" || typeof data.account_number !== "string") {
      throw new PaystackApiError("Paystack returned an invalid bank account.");
    }
    return { accountName: data.account_name, accountNumber: data.account_number };
  }

  async listBanks(): Promise<PaystackBank[]> {
    const query = new URLSearchParams({
      country: "nigeria",
      currency: "NGN",
      perPage: "100",
    });
    const response = await this.fetcher(`${PAYSTACK_API}/bank?${query}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${this.secretKey}` },
    });
    const { data } = await this.readResponse(response, "Paystack bank list retrieval failed.");
    if (!Array.isArray(data)) {
      throw new PaystackApiError("Paystack returned an invalid bank list.");
    }

    return data.flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const bank = entry as Record<string, unknown>;
      if (
        bank.active !== true ||
        typeof bank.name !== "string" ||
        !bank.name.trim() ||
        typeof bank.code !== "string" ||
        !bank.code.trim()
      ) {
        return [];
      }
      return [{ name: bank.name.trim(), code: bank.code.trim() }];
    });
  }

  async createTransferRecipient(input: {
    name: string;
    accountNumber: string;
    bankCode: string;
  }): Promise<string> {
    const response = await this.fetcher(`${PAYSTACK_API}/transferrecipient`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "nuban",
        name: input.name,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: "NGN",
      }),
    });
    const { data } = await this.readResponse(
      response,
      "Paystack payout recipient registration failed.",
    );
    if (typeof data.recipient_code !== "string") {
      throw new PaystackApiError("Paystack returned an invalid payout recipient.");
    }
    return data.recipient_code;
  }

  async initiateTransfer(input: {
    amountKobo: number;
    recipientCode: string;
    reference: string;
    reason: string;
  }): Promise<PaystackTransferResult> {
    const response = await this.fetcher(`${PAYSTACK_API}/transfer`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source: "balance",
        amount: input.amountKobo,
        recipient: input.recipientCode,
        reference: input.reference,
        reason: input.reason,
      }),
    });
    const { data } = await this.readResponse(response, "Paystack transfer request failed.");
    if (
      typeof data.reference !== "string" ||
      data.reference !== input.reference ||
      typeof data.status !== "string"
    ) {
      throw new PaystackApiError("Paystack returned an invalid transfer response.");
    }
    return {
      reference: data.reference,
      transferCode: typeof data.transfer_code === "string" ? data.transfer_code : null,
      status: data.status,
    };
  }

  async verifyTransfer(reference: string): Promise<{ reference: string; status: string }> {
    const response = await this.fetcher(
      `${PAYSTACK_API}/transfer/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${this.secretKey}` },
      },
    );
    const { data } = await this.readResponse(response, "Paystack transfer verification failed.");
    if (typeof data.reference !== "string" || typeof data.status !== "string") {
      throw new PaystackApiError("Paystack returned an invalid transfer verification.");
    }
    return { reference: data.reference, status: data.status };
  }

  private async readResponse(
    response: Response,
    failureMessage: string,
  ): Promise<{ data: Record<string, unknown> }> {
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new PaystackApiError("Paystack returned an unreadable response.", !response.ok);
    }
    if (
      !response.ok ||
      !result ||
      typeof result !== "object" ||
      (result as Record<string, unknown>).status !== true ||
      !(result as Record<string, unknown>).data ||
      typeof (result as Record<string, unknown>).data !== "object"
    ) {
      throw new PaystackApiError(
        failureMessage,
        !response.ok ||
          Boolean(
            result &&
            typeof result === "object" &&
            (result as Record<string, unknown>).status === false,
          ),
      );
    }
    return { data: (result as { data: Record<string, unknown> }).data };
  }
}
