import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const locator = {
    fill: vi.fn().mockResolvedValue(undefined),
    click: vi.fn().mockResolvedValue(undefined),
    waitFor: vi.fn().mockResolvedValue(undefined),
  };
  const page = {
    goto: vi.fn().mockResolvedValue(undefined),
    getByPlaceholder: vi.fn(() => locator),
    getByRole: vi.fn(() => locator),
    getByText: vi.fn(() => locator),
  };
  const context = {
    newPage: vi.fn().mockResolvedValue(page),
    pages: vi.fn(() => []),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const browser = { newContext: vi.fn().mockResolvedValue(context) };

  return {
    launch: vi.fn(),
    executablePath: vi.fn(),
    browserArgs: ["--serverless-chromium-arg"],
    browser,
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
        .mockResolvedValue(
          new Response(JSON.stringify({ users: [{ localId: "user-1" }] }), { status: 200 }),
        ),
    );
    vi.stubGlobal("__baanoolSession", undefined);
    mocks.executablePath.mockResolvedValue("/opt/chromium/chrome");
    mocks.launch.mockResolvedValue(mocks.browser);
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
