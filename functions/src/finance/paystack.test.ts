import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { PaystackClient, verifyPaystackWebhookSignature } from "./paystack";

describe("verifyPaystackWebhookSignature", () => {
  const secret = "sk_test_example";
  const body = Buffer.from('{"event":"charge.success","data":{"reference":"ref-1"}}');

  it("accepts a valid SHA-512 signature for the exact raw body", () => {
    const signature = createHmac("sha512", secret).update(body).digest("hex");

    expect(verifyPaystackWebhookSignature(body, signature, secret)).toBe(true);
  });

  it("rejects a missing, malformed, or mismatched signature", () => {
    const signature = createHmac("sha512", secret).update(body).digest("hex");

    expect(verifyPaystackWebhookSignature(body, undefined, secret)).toBe(false);
    expect(verifyPaystackWebhookSignature(body, "invalid", secret)).toBe(false);
    expect(
      verifyPaystackWebhookSignature(Buffer.from('{"event":"charge.failed"}'), signature, secret),
    ).toBe(false);
  });
});

describe("PaystackClient", () => {
  it("returns active Nigerian banks with names and codes for the payout picker", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: [
            { name: "Access Bank", code: "044", active: true },
            { name: "Closed Bank", code: "999", active: false },
            { name: "Malformed Bank", code: "", active: true },
          ],
        }),
        { status: 200 },
      ),
    );
    const client = new PaystackClient("sk_test_example", fetcher);

    await expect(client.listBanks()).resolves.toEqual([{ name: "Access Bank", code: "044" }]);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.paystack.co/bank?country=nigeria&currency=NGN&perPage=100",
      { method: "GET", headers: { Authorization: "Bearer sk_test_example" } },
    );
  });

  it("verifies transfer status before treating a transfer webhook as final", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: { reference: "SSXW_test", status: "success", transfer_code: "TRF_test" },
        }),
        { status: 200 },
      ),
    );
    const client = new PaystackClient("sk_test_example", fetcher);

    await expect(client.verifyTransfer("SSXW_test")).resolves.toEqual({
      reference: "SSXW_test",
      status: "success",
    });
  });

  it("verifies bank details, registers a recipient, and submits a transfer", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: true,
            data: { account_name: "Test User", account_number: "0123456789" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: true, data: { recipient_code: "RCP_test" } }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: true,
            data: { reference: "SSXW_test", transfer_code: "TRF_test", status: "pending" },
          }),
          { status: 200 },
        ),
      );
    const client = new PaystackClient("sk_test_example", fetcher);

    await expect(client.resolveBankAccount("0123456789", "044")).resolves.toEqual({
      accountName: "Test User",
      accountNumber: "0123456789",
    });
    await expect(
      client.createTransferRecipient({
        name: "Test User",
        accountNumber: "0123456789",
        bankCode: "044",
      }),
    ).resolves.toBe("RCP_test");
    await expect(
      client.initiateTransfer({
        amountKobo: 250_000,
        recipientCode: "RCP_test",
        reference: "SSXW_test",
        reason: "Wallet withdrawal",
      }),
    ).resolves.toEqual({
      reference: "SSXW_test",
      transferCode: "TRF_test",
      status: "pending",
    });
    expect(fetcher).toHaveBeenNthCalledWith(
      3,
      "https://api.paystack.co/transfer",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          source: "balance",
          amount: 250_000,
          recipient: "RCP_test",
          reference: "SSXW_test",
          reason: "Wallet withdrawal",
        }),
      }),
    );
  });

  it("initializes checkout with the server-supplied invoice amount and reference", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/example",
            access_code: "access-code",
            reference: "invoice-ref",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const client = new PaystackClient("sk_test_example", fetcher);

    const result = await client.initializeTransaction({
      email: "agent@example.com",
      amount: 2_255_000,
      reference: "invoice-ref",
      metadata: { paymentId: "request-1" },
    });

    expect(result).toEqual({
      authorizationUrl: "https://checkout.paystack.com/example",
      accessCode: "access-code",
      reference: "invoice-ref",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.paystack.co/transaction/initialize",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "agent@example.com",
          amount: 2_255_000,
          reference: "invoice-ref",
          metadata: { paymentId: "request-1" },
        }),
      }),
    );
  });

  it("surfaces provider errors instead of returning a fake checkout result", async () => {
    const client = new PaystackClient(
      "sk_test_example",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: false, message: "Invalid key" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(
      client.initializeTransaction({
        email: "agent@example.com",
        amount: 100_000,
        reference: "invoice-ref",
        metadata: { paymentId: "request-1" },
      }),
    ).rejects.toMatchObject({
      message: "Paystack checkout initialization failed.",
      definitive: true,
    });
  });
});
