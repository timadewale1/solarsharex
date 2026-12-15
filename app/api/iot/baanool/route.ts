import chromium from "@sparticuz/chromium";
import { randomUUID } from "node:crypto";
import { chromium as playwrightChromium, type BrowserContext } from "playwright-core";
import { NextResponse } from "next/server";
import { parseBaanoolDeviceText } from "@/lib/iot/baanool-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type BaanoolSession = {
  context: BrowserContext;
  expiresAt: number;
};

type PageLockWaiter = {
  resolve: (acquired: boolean) => void;
  timeout: ReturnType<typeof setTimeout>;
};

const pageLockTimeoutMs = 8_000;
const retryRemainingBudgetMs = 20_000;
let pageLockHeld = false;
const pageLockQueue: PageLockWaiter[] = [];

declare global {
  var __baanoolSession: BaanoolSession | undefined;
}

class PageLockTimeoutError extends Error {
  constructor() {
    super("Another BAANOO request is still in progress.");
    this.name = "PageLockTimeoutError";
  }
}

class InvalidFirebaseTokenError extends Error {
  constructor() {
    super("Your login is invalid or expired.");
    this.name = "InvalidFirebaseTokenError";
  }
}

function errorResponse(
  error: string,
  status: number,
  requestId: string,
  errorCode: string,
  retryable = false,
) {
  return NextResponse.json(
    {
      error,
      requestId,
      errorCode,
      ...(retryable ? { retryable: true } : {}),
    },
    { status },
  );
}

function isTransientPortalError(error: unknown) {
  if (!(error instanceof Error)) return false;
  return /(?:net::ERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|CONNECTION_REFUSED|TIMED_OUT|NETWORK_CHANGED)|\b(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)\b)/i.test(
    error.message,
  );
}

async function withTransientRetry<T>(
  operation: () => Promise<T>,
  requestId: string,
  deadline: number,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isTransientPortalError(error) || deadline - Date.now() < retryRemainingBudgetMs) {
      throw error;
    }
    console.warn("Retrying BAANOO request after a transient portal error", {
      requestId,
      errorCode: "transient_portal_error",
    });
    return operation();
  }
}

function acquirePageLock() {
  if (!pageLockHeld) {
    pageLockHeld = true;
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    const waiter: PageLockWaiter = {
      resolve,
      timeout: setTimeout(() => {
        const index = pageLockQueue.indexOf(waiter);
        if (index >= 0) pageLockQueue.splice(index, 1);
        resolve(false);
      }, pageLockTimeoutMs),
    };
    pageLockQueue.push(waiter);
  });
}

function releasePageLock() {
  const next = pageLockQueue.shift();
  if (next) {
    clearTimeout(next.timeout);
    next.resolve(true);
    return;
  }
  pageLockHeld = false;
}

async function withPageLock<T>(operation: () => Promise<T>): Promise<T> {
  if (!(await acquirePageLock())) throw new PageLockTimeoutError();
  try {
    return await operation();
  } finally {
    releasePageLock();
  }
}

async function verifyFirebaseToken(token: string) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) throw new Error("Firebase web configuration is unavailable.");
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!response.ok) throw new InvalidFirebaseTokenError();
  const data = (await response.json()) as {
    users?: Array<{ localId: string; email?: string }>;
  };
  const user = data.users?.[0];
  if (!user?.localId) throw new InvalidFirebaseTokenError();
  return user;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getSession() {
  const now = Date.now();
  if (globalThis.__baanoolSession && globalThis.__baanoolSession.expiresAt > now) {
    return globalThis.__baanoolSession.context;
  }
  if (globalThis.__baanoolSession) {
    await globalThis.__baanoolSession.context.close().catch(() => undefined);
  }

  const email = process.env.BAANOO_TEST_EMAIL;
  const password = process.env.BAANOO_TEST_PASSWORD;
  if (!email || !password) {
    throw new Error("BAANOO portal test credentials are not configured.");
  }

  const browser =
    process.env.VERCEL === "1" || process.platform === "linux"
      ? await playwrightChromium.launch({
          args: chromium.args,
          executablePath: await chromium.executablePath(),
          headless: true,
        })
      : await playwrightChromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("https://www.baanooliot.com/login", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.getByPlaceholder("Please enter your account/email").fill(email);
  await page.getByPlaceholder("Please enter a password with 6~20 length characters").fill(password);
  await page.getByRole("button", { name: /^Login$/i }).click();
  await page.getByText("my device", { exact: true }).waitFor({ state: "visible", timeout: 45_000 });

  globalThis.__baanoolSession = {
    context,
    expiresAt: now + 12 * 60 * 60 * 1000,
  };
  return context;
}

async function readDevice(equipmentName: string) {
  return withPageLock(async () => {
    const context = await getSession();
    const page =
      context.pages().find((candidate) => candidate.url().includes("baanooliot.com")) ??
      (await context.newPage());
    await page.bringToFront();
    await page.goto("https://www.baanooliot.com/", {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    const pump = page
      .getByRole("treeitem", { name: new RegExp(escapeRegExp(equipmentName), "i") })
      .first();
    await pump.waitFor({ state: "visible", timeout: 45_000 });
    await pump.click({ force: true });
    await page.waitForTimeout(4_000);

    const button = page
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(equipmentName)}(?:\\s|$)`, "i") })
      .first();
    if ((await button.count()) > 0) {
      await button.click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(2_000);
    }

    const body = await page.locator("body").innerText();
    return parseBaanoolDeviceText(body, equipmentName);
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const deadline = Date.now() + maxDuration * 1_000;
  try {
    const authorization = request.headers.get("authorization");
    const token = authorization?.replace(/^Bearer\s+/i, "");
    if (!token) return errorResponse("Sign in is required.", 401, requestId, "missing_auth");
    await verifyFirebaseToken(token);

    const body = (await request.json()) as {
      action?: "login" | "connect" | "refresh";
      equipmentName?: string;
    };
    if (body.action === "login") {
      await withTransientRetry(() => withPageLock(() => getSession()), requestId, deadline);
      return NextResponse.json({ connected: true, expiresInHours: 12 });
    }
    if (body.action !== "connect" && body.action !== "refresh") {
      return errorResponse("Invalid IoT action.", 400, requestId, "invalid_action");
    }
    const equipmentName = body.equipmentName?.trim();
    if (!equipmentName) {
      return errorResponse("Equipment name is required.", 400, requestId, "missing_equipment_name");
    }
    const telemetry = await withTransientRetry(
      () => readDevice(equipmentName),
      requestId,
      deadline,
    );
    return NextResponse.json({ telemetry });
  } catch (error) {
    if (error instanceof InvalidFirebaseTokenError) {
      console.error("BAANOO request failed", { requestId, errorCode: "invalid_auth" });
      return errorResponse(error.message, 401, requestId, "invalid_auth");
    }
    if (error instanceof PageLockTimeoutError) {
      console.error("BAANOO request failed", { requestId, errorCode: "lock_timeout" });
      return errorResponse(error.message, 503, requestId, "lock_timeout", true);
    }
    const errorCode = isTransientPortalError(error) ? "transient_portal_error" : "portal_error";
    console.error("BAANOO request failed", { requestId, errorCode });
    return errorResponse(
      error instanceof Error ? error.message : "Unable to connect to the IoT device.",
      502,
      requestId,
      errorCode,
    );
  }
}
