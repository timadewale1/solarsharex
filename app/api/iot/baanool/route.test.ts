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

  return {
    launch: vi.fn(),
    executablePath: vi.fn(),
    browserArgs: ["--serverless-chromium-arg"],
    browser,
    context,
    page,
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

import { POST } from "./route";

describe("Baanool IoT route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "test-api-key");
    vi.stubEnv("BAANOO_TEST_EMAIL", "test@example.com");
    vi.stubEnv("BAANOO_TEST_PASSWORD", "test-password");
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
    const makeRequest = () =>
      new Request("https://solarsharex.example/api/iot/baanool", {
        method: "POST",
        headers: {
          authorization: "Bearer firebase-test-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
      });

    const firstRequest = POST(makeRequest());
    await firstNavigationStarted;
    const secondRequest = POST(makeRequest());
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(mocks.page.goto).toHaveBeenCalledTimes(1);

    releaseFirstNavigation();
    const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);
    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status, await secondResponse.clone().text()).toBe(200);
    expect(mocks.page.goto).toHaveBeenCalledTimes(2);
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
    const makeRequest = () =>
      new Request("https://solarsharex.example/api/iot/baanool", {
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
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(8_000);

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
      mocks.page.locator.mockImplementationOnce(() => ({
        innerText: vi.fn().mockResolvedValue(panel),
      }));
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
