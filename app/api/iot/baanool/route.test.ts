import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const locator = {
    fill: vi.fn().mockResolvedValue(undefined),
    click: vi.fn().mockResolvedValue(undefined),
    waitFor: vi.fn().mockResolvedValue(undefined),
    first: vi.fn(() => locator),
    count: vi.fn().mockResolvedValue(0),
  };
  const page = {
    goto: vi.fn().mockResolvedValue(undefined),
    getByPlaceholder: vi.fn(() => locator),
    getByRole: vi.fn(() => locator),
    getByText: vi.fn(() => locator),
    url: vi.fn(() => "https://www.baanooliot.com/"),
    bringToFront: vi.fn().mockResolvedValue(undefined),
    waitForTimeout: vi.fn().mockResolvedValue(undefined),
    locator: vi.fn(() => ({
      innerText: vi
        .fn()
        .mockResolvedValue(
          [
            "Device name: Pump 1",
            "latitude and longitude: 7.531365,8.999344",
            "status: still",
            "ACC: Turn on",
            "gsm: Strong",
            "Battery: 100",
          ].join("\n"),
        ),
    })),
  };
  const context = {
    newPage: vi.fn().mockResolvedValue(page),
    pages: vi.fn(() => [page]),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const browser = { newContext: vi.fn().mockResolvedValue(context) };
  const verifyIdToken = vi.fn();

  return {
    launch: vi.fn(),
    executablePath: vi.fn(),
    browserArgs: ["--serverless-chromium-arg"],
    browser,
    context,
    locator,
    page,
    verifyIdToken,
  };
});

vi.mock("@sparticuz/chromium", () => ({
  default: {
    args: mocks.browserArgs,
    executablePath: mocks.executablePath,
  },
}));

vi.mock("playwright", () => ({ chromium: { launch: mocks.launch } }));
vi.mock("playwright-core", () => ({ chromium: { launch: mocks.launch } }));
vi.mock("google-auth-library", () => ({
  OAuth2Client: vi.fn(() => ({ verifyIdToken: mocks.verifyIdToken })),
}));

import { POST } from "./route";

describe("Baanool IoT route", () => {
  const pollAudience = "https://solarsharex.example/api/iot/baanool";
  const serviceAccountEmail = "718143775313-compute@developer.gserviceaccount.com";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "test-api-key");
    vi.stubEnv("BAANOO_TEST_EMAIL", "test@example.com");
    vi.stubEnv("BAANOO_TEST_PASSWORD", "test-password");
    vi.stubEnv("BAANOO_POLL_SERVICE_ACCOUNT_EMAIL", serviceAccountEmail);
    vi.stubEnv("VERCEL", "1");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ users: [{ localId: "user-1" }] }), { status: 200 }),
          ),
        ),
    );
    vi.stubGlobal("__baanoolSession", undefined);
    mocks.executablePath.mockResolvedValue("/opt/chromium/chrome");
    mocks.launch.mockResolvedValue(mocks.browser);
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ email: serviceAccountEmail, email_verified: true }),
    });
  });

  it("accepts a trusted Google service identity for a server poll batch", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.verifyIdToken).toHaveBeenCalledWith({
      idToken: "google-poller-token",
      audience: pollAudience,
    });
    expect(await response.json()).toMatchObject({
      results: [{ equipmentId: "equipment-1", telemetry: { batteryPercent: 100 } }],
    });
  });

  it("rejects a Google poll token with the wrong audience", async () => {
    mocks.verifyIdToken.mockRejectedValue(new Error("Wrong recipient, payload audience mismatch"));
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer wrong-audience-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "poll", devices: [] }),
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ errorCode: "invalid_auth" });
    expect(mocks.page.goto).not.toHaveBeenCalled();
  });

  it("rejects a Google poll token from a different service account", async () => {
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ email: "other-service@solarsharex.iam.gserviceaccount.com" }),
    });
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer untrusted-service-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "poll", devices: [] }),
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ errorCode: "invalid_auth" });
    expect(mocks.page.goto).not.toHaveBeenCalled();
  });

  it("returns successful telemetry and a safe failure code when a batch device fails", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    mocks.page.goto.mockRejectedValueOnce(new Error("portal selector missing"));
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [
            { equipmentId: "equipment-1", equipmentName: "Pump 1" },
            { equipmentId: "equipment-2", equipmentName: "Pump 1" },
          ],
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      results: [
        { equipmentId: "equipment-1", errorCode: "portal_error" },
        { equipmentId: "equipment-2", telemetry: { batteryPercent: 100 } },
      ],
    });
  });

  it("reports the failed portal stage to the Firebase poller", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    mocks.page.goto.mockRejectedValueOnce(new Error("navigation failed"));
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
        }),
      }),
    );

    expect(await response.json()).toMatchObject({
      results: [
        {
          equipmentId: "equipment-1",
          errorCode: "portal_error",
          failureReason: "portal_error",
          failureStage: "navigation",
        },
      ],
    });
  });

  it("reports portal device-name candidates when the configured name is missing", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const otherPumpBody = {
      innerText: vi
        .fn()
        .mockResolvedValue(
          [
            "Device name: Other Pump",
            "latitude and longitude: 7.531365,8.999344",
            "status: still",
            "ACC: Turn on",
            "gsm: Strong",
          ].join("\n"),
        ),
    };
    mocks.page.locator.mockReturnValueOnce(otherPumpBody).mockReturnValueOnce(otherPumpBody);
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
        }),
      }),
    );

    expect(await response.json()).toMatchObject({
      results: [
        {
          equipmentId: "equipment-1",
          errorCode: "portal_error",
          failureReason: "device_name_not_found",
          failureStage: "device_panel",
          routeDiagnosticsVersion: "device-name-candidates-v2",
          deviceNameCandidateCount: 1,
          deviceNameCandidates: ["Other Pump"],
        },
      ],
    });
  });

  it("reselects the device when the details body still shows another pump", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const targetTelemetry = [
      "Device name: 00001NA - 1.2HP",
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
    ].join("\n");
    mocks.page.locator
      .mockReturnValueOnce({
        innerText: vi
          .fn()
          .mockResolvedValue(
            [
              "Device name: 00002NA - 2HP Pump (303F/G)",
              "latitude and longitude: 7.531365,8.999344",
              "status: still",
              "ACC: Turn on",
              "gsm: Strong",
            ].join("\n"),
          ),
      })
      .mockReturnValueOnce({
        innerText: vi.fn().mockResolvedValue(targetTelemetry),
      });

    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "00001NA - 1.2HP" }],
        }),
      }),
    );

    expect(await response.json()).toMatchObject({
      results: [
        {
          equipmentId: "equipment-1",
          telemetry: {
            location: { latitude: 8.999344, longitude: 7.531365 },
            powerState: "on",
          },
        },
      ],
    });
    expect(mocks.locator.click).toHaveBeenCalledTimes(2);
  });

  it("marks Playwright timeouts retryable for the Firebase poller", async () => {
    vi.useFakeTimers();
    const originalNow = Date.now();
    vi.setSystemTime(originalNow);
    mocks.page.goto.mockImplementationOnce(async () => {
      vi.setSystemTime(originalNow + 41_000);
      throw Object.assign(new Error("Timeout 45000ms exceeded"), { name: "TimeoutError" });
    });
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });

    try {
      const response = await POST(
        new Request(pollAudience, {
          method: "POST",
          headers: {
            authorization: "Bearer google-poller-token",
            "x-baanool-poll": "1",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            action: "poll",
            devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
          }),
        }),
      );

      expect(await response.json()).toMatchObject({
        results: [
          {
            equipmentId: "equipment-1",
            errorCode: "transient_portal_error",
            failureReason: "playwright_timeout",
            failureStage: "navigation",
            retryable: true,
          },
        ],
      });
      expect(mocks.page.goto).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not report telemetry when opening the device details fails", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    mocks.page.getByRole
      .mockImplementationOnce(() => mocks.locator)
      .mockImplementationOnce(() => {
        mocks.locator.count.mockResolvedValueOnce(1);
        return mocks.locator;
      });
    mocks.locator.click
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("detail button failed"));
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
        }),
      }),
    );

    expect(await response.json()).toMatchObject({
      results: [
        {
          equipmentId: "equipment-1",
          errorCode: "portal_error",
          failureReason: "portal_error",
          failureStage: "device_panel",
        },
      ],
    });
  });

  it("rejects poll batches larger than five devices", async () => {
    const response = await POST(
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer google-poller-token",
          "x-baanool-poll": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action: "poll",
          devices: Array.from({ length: 6 }, (_, index) => ({
            equipmentId: `equipment-${index}`,
            equipmentName: `Pump ${index}`,
          })),
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ errorCode: "invalid_poll_batch" });
    expect(mocks.page.goto).not.toHaveBeenCalled();
  });

  it("serializesConcurrentRequestsOnSharedPage", async () => {
    let releaseFirstNavigation!: () => void;
    let signalFirstNavigation!: () => void;
    const firstNavigation = new Promise<void>((resolve) => {
      releaseFirstNavigation = resolve;
    });
    const firstNavigationStarted = new Promise<void>((resolve) => {
      signalFirstNavigation = resolve;
    });
    mocks.page.goto.mockImplementationOnce(() => {
      signalFirstNavigation();
      return firstNavigation;
    });
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const makeRequest = (equipmentName: string) =>
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName }),
      });
    const createBody = (equipmentName: string) => ({
      innerText: vi
        .fn()
        .mockResolvedValue(
          [
            `Device name: ${equipmentName}`,
            "latitude and longitude: 7.531365,8.999344",
            "status: still",
            "ACC: Turn on",
            "gsm: Strong",
          ].join("\n"),
        ),
    });
    mocks.page.locator
      .mockReturnValueOnce(createBody("Pump 1"))
      .mockReturnValueOnce(createBody("Pump 2"));

    const firstRequest = POST(makeRequest("Pump 1"));
    await firstNavigationStarted;
    const secondRequest = POST(makeRequest("Pump 2"));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(mocks.page.goto).toHaveBeenCalledTimes(1);

    releaseFirstNavigation();
    const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);
    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status, await secondResponse.clone().text()).toBe(200);
    expect(mocks.page.goto).toHaveBeenCalledTimes(2);
  });

  it("shares an in-flight browser read for duplicate requests to the same pump", async () => {
    let releaseNavigation!: () => void;
    let signalNavigation!: () => void;
    const navigation = new Promise<void>((resolve) => {
      releaseNavigation = resolve;
    });
    const navigationStarted = new Promise<void>((resolve) => {
      signalNavigation = resolve;
    });
    mocks.page.goto.mockImplementationOnce(() => {
      signalNavigation();
      return navigation;
    });
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const makeRequest = () =>
      new Request(pollAudience, {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
      });

    const firstRequest = POST(makeRequest());
    try {
      await navigationStarted;
      const secondRequest = POST(makeRequest());
      await Promise.resolve();
      await Promise.resolve();

      expect(mocks.page.goto).toHaveBeenCalledTimes(1);

      releaseNavigation();
      const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);
      expect(firstResponse.status).toBe(200);
      expect(secondResponse.status).toBe(200);
      expect(mocks.page.goto).toHaveBeenCalledTimes(1);
    } finally {
      releaseNavigation();
    }
  });

  it("returnsRetryable503WhenPageLockTimesOut", async () => {
    vi.useFakeTimers();
    let releaseNavigation!: () => void;
    let signalNavigation!: () => void;
    const navigation = new Promise<void>((resolve) => {
      releaseNavigation = resolve;
    });
    const navigationStarted = new Promise<void>((resolve) => {
      signalNavigation = resolve;
    });
    mocks.page.goto.mockImplementationOnce(() => {
      signalNavigation();
      return navigation;
    });
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const makeRequest = (equipmentName: string) =>
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName }),
      });

    const firstRequest = POST(makeRequest("Pump 1"));
    try {
      await navigationStarted;
      const secondRequest = POST(makeRequest("Pump 2"));
      let secondResponseResolved = false;
      void secondRequest.then(() => {
        secondResponseResolved = true;
      });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(8_000);
      expect(secondResponseResolved).toBe(false);
      await vi.advanceTimersByTimeAsync(11_999);
      expect(secondResponseResolved).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      const secondResponse = await secondRequest;
      const body = await secondResponse.json();
      expect(secondResponse.status).toBe(503);
      expect(body).toMatchObject({
        retryable: true,
        errorCode: "lock_timeout",
      });
      expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      releaseNavigation();
      vi.useRealTimers();
    }
    await firstRequest;
  });

  it("retriesTransientPortalFailureOnce", async () => {
    mocks.page.goto.mockRejectedValueOnce(new Error("net::ERR_CONNECTION_RESET"));
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const response = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.page.goto).toHaveBeenCalledTimes(2);
    expect(await response.json()).toMatchObject({ telemetry: { batteryPercent: 100 } });
  });

  it("returnsCorrelated502WithoutRetryingUnknownPortalErrors", async () => {
    mocks.page.goto.mockRejectedValueOnce(new Error("portal selector missing"));
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const response = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({ error: "portal selector missing", errorCode: "portal_error" });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.retryable).toBeUndefined();
    expect(mocks.page.goto).toHaveBeenCalledOnce();
  });

  it("doesNotRetryWhenDeviceIsMissingOrTelemetryIsInvalid", async () => {
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });
    const invalidPanels = [
      "Device name: Other Pump\nlatitude and longitude: 7.5,9\nstatus: still\nACC: On\ngsm: Strong",
      "Device name: Pump 1\nstatus: still",
    ];

    for (const [index, panel] of invalidPanels.entries()) {
      const bodyPanel = { innerText: vi.fn().mockResolvedValue(panel) };
      mocks.page.locator.mockReturnValueOnce(bodyPanel);
      if (index === 0) mocks.page.locator.mockReturnValueOnce(bodyPanel);
      const response = await POST(
        new Request("https://solarsharex.example/api/iot/baanool", {
          method: "POST",
          headers: {
            authorization: "Bearer firebase-test-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(502);
      expect(body.errorCode).toBe("portal_error");
      expect(mocks.page.goto).toHaveBeenCalledTimes(index + 1);
    }
  });

  it("returns401ForInvalidFirebaseToken", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 401 }))),
    );
    const response = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer invalid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "login" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.errorCode).toBe("invalid_auth");
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("preserves400ForInvalidActionAndMissingEquipment", async () => {
    const invalidAction = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "unsupported" }),
      }),
    );
    const missingEquipment = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName: "  " }),
      }),
    );
    const [invalidActionBody, missingEquipmentBody] = await Promise.all([
      invalidAction.json(),
      missingEquipment.json(),
    ]);

    expect(invalidAction.status).toBe(400);
    expect(invalidActionBody.errorCode).toBe("invalid_action");
    expect(invalidActionBody.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(missingEquipment.status).toBe(400);
    expect(missingEquipmentBody.errorCode).toBe("missing_equipment_name");
    expect(missingEquipmentBody.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("doesNotRetryTransientErrorWhenLessThanTwentySecondsRemain", async () => {
    vi.useFakeTimers();
    const originalNow = Date.now();
    vi.setSystemTime(originalNow);
    mocks.page.goto.mockImplementationOnce(async () => {
      vi.setSystemTime(originalNow + 41_000);
      throw new Error("net::ERR_CONNECTION_RESET");
    });
    vi.stubGlobal("__baanoolSession", {
      context: mocks.context,
      expiresAt: Date.now() + 60_000,
    });

    try {
      const response = await POST(
        new Request("https://solarsharex.example/api/iot/baanool", {
          method: "POST",
          headers: {
            authorization: "Bearer firebase-test-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(502);
      expect(body.errorCode).toBe("transient_portal_error");
      expect(mocks.page.goto).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("launches with a packaged Chromium executable in the serverless runtime", async () => {
    const response = await POST(
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "login" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.executablePath).toHaveBeenCalledOnce();
    expect(mocks.launch).toHaveBeenCalledWith({
      args: mocks.browserArgs,
      executablePath: "/opt/chromium/chrome",
      headless: true,
    });

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
