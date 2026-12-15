import chromium from "@sparticuz/chromium";
import { randomUUID } from "node:crypto";
import { chromium as playwrightChromium, type BrowserContext } from "playwright-core";
import { OAuth2Client } from "google-auth-library";
import { NextResponse } from "next/server";
import {
  getBaanoolDeviceNameCandidates,
  hasBaanoolDeviceName,
  parseBaanoolDeviceText,
} from "@/lib/iot/baanool-parser";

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

const pageLockTimeoutMs = 20_000;
const retryRemainingBudgetMs = 20_000;
const maxPollBatchSize = 5;
const routeDiagnosticsVersion = "device-name-candidates-v2";
const googleAuthClient = new OAuth2Client();
let pageLockHeld = false;
const pageLockQueue: PageLockWaiter[] = [];
const inFlightDeviceReads = new Map<string, Promise<ReturnType<typeof parseBaanoolDeviceText>>>();

type PollDevice = {
  equipmentId: string;
  equipmentName: string;
};

type BaanoolReadStage =
  | "session_setup"
  | "navigation"
  | "device_selection"
  | "device_panel"
  | "telemetry_read"
  | "telemetry_parse";

declare global {
  var __baanoolSession: BaanoolSession | undefined;
}

class BaanoolDeviceReadError extends Error {
  constructor(
    readonly stage: BaanoolReadStage,
    readonly originalError: unknown,
    readonly deviceNameCandidates?: string[],
  ) {
    super(originalError instanceof Error ? originalError.message : "BAANOO device read failed.");
    this.name = "BaanoolDeviceReadError";
  }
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

class InvalidPollerTokenError extends Error {
  constructor() {
    super("The server polling identity is invalid.");
    this.name = "InvalidPollerTokenError";
  }
}

class PollIdentityConfigurationError extends Error {
  constructor() {
    super("The server polling identity is not configured.");
    this.name = "PollIdentityConfigurationError";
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
  const cause = error instanceof BaanoolDeviceReadError ? error.originalError : error;
  if (!(cause instanceof Error)) return false;
  if (cause.name === "TimeoutError") return true;
  return /(?:net::ERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|CONNECTION_REFUSED|TIMED_OUT|NETWORK_CHANGED)|\b(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)\b)/i.test(
    cause.message,
  );
}

function getPortalFailureDetails(error: unknown) {
  if (error instanceof PageLockTimeoutError) {
    return { failureReason: "lock_timeout", failureStage: "page_lock" };
  }

  const cause = error instanceof BaanoolDeviceReadError ? error.originalError : error;
  const failureStage = error instanceof BaanoolDeviceReadError ? error.stage : "unknown";
  const candidates =
    error instanceof BaanoolDeviceReadError ? error.deviceNameCandidates : undefined;
  const candidateDetails =
    candidates !== undefined
      ? {
          routeDiagnosticsVersion,
          deviceNameCandidateCount: candidates.length,
          deviceNameCandidates: candidates,
        }
      : {};
  if (cause instanceof Error && cause.name === "TimeoutError") {
    return { failureReason: "playwright_timeout", failureStage, ...candidateDetails };
  }
  if (cause instanceof Error && /Could not find .* in the BAANOO portal\./i.test(cause.message)) {
    return { failureReason: "device_name_not_found", failureStage, ...candidateDetails };
  }
  if (isTransientPortalError(cause)) {
    return { failureReason: "network_error", failureStage, ...candidateDetails };
  }
  return { failureReason: "portal_error", failureStage, ...candidateDetails };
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

async function verifyPollerToken(token: string, audience: string) {
  const expectedEmail = process.env.BAANOO_POLL_SERVICE_ACCOUNT_EMAIL;
  if (!expectedEmail) throw new PollIdentityConfigurationError();

  let ticket;
  try {
    ticket = await googleAuthClient.verifyIdToken({ idToken: token, audience });
  } catch {
    throw new InvalidPollerTokenError();
  }
  const payload = ticket.getPayload();
  if (payload?.email !== expectedEmail || payload.email_verified !== true) {
    throw new InvalidPollerTokenError();
  }
}

function parsePollDevices(value: unknown): PollDevice[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxPollBatchSize) {
    return undefined;
  }

  const devices: PollDevice[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return undefined;
    const record = item as Record<string, unknown>;
    const equipmentId = typeof record.equipmentId === "string" ? record.equipmentId.trim() : "";
    const equipmentName =
      typeof record.equipmentName === "string" ? record.equipmentName.trim() : "";
    if (!equipmentId || equipmentId.length > 128 || !equipmentName || equipmentName.length > 100) {
      return undefined;
    }
    devices.push({ equipmentId, equipmentName });
  }

  return new Set(devices.map((device) => device.equipmentId)).size === devices.length
    ? devices
    : undefined;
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

function normalizeDeviceReadKey(equipmentName: string) {
  return equipmentName
    .normalize("NFKC")
    .replace(/\u00a0/g, " ")
    .replace(/[‐‑‒–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function readDevice(equipmentName: string) {
  const key = normalizeDeviceReadKey(equipmentName);
  const existingRead = inFlightDeviceReads.get(key);
  if (existingRead) return existingRead;

  const read = readDeviceFromPortal(equipmentName);
  inFlightDeviceReads.set(key, read);
  const clearRead = () => {
    if (inFlightDeviceReads.get(key) === read) inFlightDeviceReads.delete(key);
  };
  void read.then(clearRead, clearRead);
  return read;
}

async function readDeviceFromPortal(equipmentName: string) {
  return withPageLock(async () => {
    let stage: BaanoolReadStage = "session_setup";
    let deviceNameCandidates: string[] | undefined;
    try {
      const context = await getSession();
      const page =
        context.pages().find((candidate) => candidate.url().includes("baanooliot.com")) ??
        (await context.newPage());
      stage = "navigation";
      await page.bringToFront();
      await page.goto("https://www.baanooliot.com/", {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      stage = "device_selection";
      const pump = page
        .getByRole("treeitem", { name: new RegExp(escapeRegExp(equipmentName), "i") })
        .first();
      await pump.waitFor({ state: "visible", timeout: 45_000 });
      await pump.click({ force: true });
      stage = "device_panel";
      await page.waitForTimeout(4_000);

      const button = page
        .getByRole("button", {
          name: new RegExp(`^${escapeRegExp(equipmentName)}(?:\\s|$)`, "i"),
        })
        .first();
      if ((await button.count()) > 0) {
        await button.click({ force: true });
        await page.waitForTimeout(2_000);
      }

      stage = "telemetry_read";
      let body = await page.locator("body").innerText();
      if (!hasBaanoolDeviceName(body, equipmentName)) {
        stage = "device_panel";
        await pump.click({ force: true });
        await page.waitForTimeout(5_000);
        stage = "telemetry_read";
        body = await page.locator("body").innerText();
      }
      deviceNameCandidates = getBaanoolDeviceNameCandidates(body);
      if (!hasBaanoolDeviceName(body, equipmentName)) {
        stage = "device_panel";
        throw new Error(`Could not find ${equipmentName} in the BAANOO portal.`);
      }
      stage = "telemetry_parse";
      return parseBaanoolDeviceText(body, equipmentName);
    } catch (error) {
      throw new BaanoolDeviceReadError(stage, error, deviceNameCandidates);
    }
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const deadline = Date.now() + maxDuration * 1_000;
  try {
    const serverPoll = request.headers.get("x-baanool-poll") === "1";
    const authorization = request.headers.get("authorization");
    const token = authorization?.replace(/^Bearer\s+/i, "");
    if (!token) return errorResponse("Sign in is required.", 401, requestId, "missing_auth");
    if (serverPoll) {
      await verifyPollerToken(token, request.url);
    } else {
      await verifyFirebaseToken(token);
    }

    const body = (await request.json()) as {
      action?: unknown;
      equipmentName?: unknown;
      devices?: unknown;
    };
    if (serverPoll) {
      if (body.action !== "poll") {
        return errorResponse("Invalid IoT action.", 400, requestId, "invalid_action");
      }
      const devices = parsePollDevices(body.devices);
      if (!devices) {
        return errorResponse("Invalid IoT poll batch.", 400, requestId, "invalid_poll_batch");
      }

      const results = [];
      for (const device of devices) {
        try {
          const telemetry = await withTransientRetry(
            () => readDevice(device.equipmentName),
            requestId,
            deadline,
          );
          results.push({ equipmentId: device.equipmentId, telemetry });
        } catch (error) {
          const errorCode =
            error instanceof PageLockTimeoutError
              ? "lock_timeout"
              : isTransientPortalError(error)
                ? "transient_portal_error"
                : "portal_error";
          const failureDetails = getPortalFailureDetails(error);
          console.error("BAANOO poll device failed", {
            requestId,
            equipmentId: device.equipmentId,
            errorCode,
            ...failureDetails,
          });
          results.push({
            equipmentId: device.equipmentId,
            errorCode,
            ...failureDetails,
            ...(errorCode === "lock_timeout" || errorCode === "transient_portal_error"
              ? { retryable: true }
              : {}),
          });
        }
      }
      return NextResponse.json({ results, requestId });
    }

    if (body.action === "login") {
      await withTransientRetry(() => withPageLock(() => getSession()), requestId, deadline);
      return NextResponse.json({ connected: true, expiresInHours: 12 });
    }
    if (body.action !== "connect" && body.action !== "refresh") {
      return errorResponse("Invalid IoT action.", 400, requestId, "invalid_action");
    }
    const equipmentName = typeof body.equipmentName === "string" ? body.equipmentName.trim() : "";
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
    if (error instanceof InvalidFirebaseTokenError || error instanceof InvalidPollerTokenError) {
      console.error("BAANOO request failed", { requestId, errorCode: "invalid_auth" });
      return errorResponse(error.message, 401, requestId, "invalid_auth");
    }
    if (error instanceof PollIdentityConfigurationError) {
      console.error("BAANOO request failed", {
        requestId,
        errorCode: "poll_identity_unconfigured",
      });
      return errorResponse(
        "Server polling is not configured.",
        503,
        requestId,
        "poll_identity_unconfigured",
      );
    }
    if (error instanceof PageLockTimeoutError) {
      console.error("BAANOO request failed", { requestId, errorCode: "lock_timeout" });
      return errorResponse(error.message, 503, requestId, "lock_timeout", true);
    }
    const errorCode = isTransientPortalError(error) ? "transient_portal_error" : "portal_error";
    console.error("BAANOO request failed", {
      requestId,
      errorCode,
      ...getPortalFailureDetails(error),
    });
    return errorResponse(
      error instanceof Error ? error.message : "Unable to connect to the IoT device.",
      502,
      requestId,
      errorCode,
    );
  }
}
